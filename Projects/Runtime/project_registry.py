"""Check every project home and generate Projects/Registry.json from their PROJECT.json manifests.

A project home is a folder Projects/<Id>/ holding PROJECT.json and README.md. The manifest is the one
source for the project's metadata; Registry.json is generated from the manifests and never hand-edited.

Published text needs Raven's approval of the exact bytes: every file in a home except PROJECT.json and
AGENTS.md must appear in the manifest's publication.approved_text with the SHA-256 of its current
content. Editing an approved file without re-approval fails the check. This holds whatever the
project repository's visibility: a private project may have a public home, and a public repository
does not make its history approved.

Usage (from the repository root):
  python Projects/Runtime/project_registry.py write   # regenerate Projects/Registry.json
  python Projects/Runtime/project_registry.py check   # exit 1 on any problem
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

PROJECTS = Path("Projects")
REGISTRY = PROJECTS / "Registry.json"
MANIFEST = "PROJECT.json"
SCHEMA = "machine-kingdom.project.v1"
REGISTRY_SCHEMA = "machine-kingdom.projects.registry.v2"
NOT_HOMES = {"Runtime", "Tests", "__pycache__"}
NO_APPROVAL_NEEDED = {MANIFEST, "AGENTS.md"}
REQUIRED_FILES = (MANIFEST, "README.md")
REQUIRED_TEXT = ("name", "summary", "status")
VISIBILITY = {"public", "private"}
NATIVE_REPOSITORY = "hurrisonferd/Machine-Kingdom"
SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
REPOSITORY = re.compile(r"^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$")
REVISION = re.compile(r"^[0-9a-f]{40}$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")


def repo_root() -> Path:
    here = Path(__file__).resolve()
    for p in here.parents:
        if (p / "KINGDOM.json").is_file():
            return p
    raise SystemExit("KINGDOM.json not found above " + str(here))


def homes(root: Path) -> list[Path]:
    base = root / PROJECTS
    if not base.is_dir():
        return []
    return sorted(p for p in base.iterdir() if p.is_dir() and p.name not in NOT_HOMES and not p.name.startswith("."))


def load(home: Path) -> dict[str, Any] | None:
    try:
        doc = json.loads((home / MANIFEST).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return doc if isinstance(doc, dict) else None


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _revision_block(doc: dict[str, Any], key: str, name: str, found: list[str]) -> dict[str, Any] | None:
    block = doc.get(key)
    if block is None:
        return None
    if not isinstance(block, dict):
        found.append(f"{name}: {key} must be an object")
        return None
    if not REVISION.fullmatch(str(block.get("revision", ""))):
        found.append(f"{name}: {key}.revision must be a full 40-character commit id")
    if not isinstance(block.get("by"), str) or not block["by"].strip():
        found.append(f"{name}: {key}.by must be non-empty text")
    if not DATE.fullmatch(str(block.get("date", ""))):
        found.append(f"{name}: {key}.date must be YYYY-MM-DD")
    field = "method" if key == "verified_revision" else "evidence"
    if not isinstance(block.get(field), str) or not block[field].strip():
        found.append(f"{name}: {key}.{field} must be non-empty text")
    return block


def home_problems(home: Path) -> list[str]:
    name = home.name
    found = [f"{name}: missing {f}" for f in REQUIRED_FILES if not (home / f).is_file()]
    if not SAFE_ID.fullmatch(name):
        found.append(f"{name}: folder name is not a usable project id")
    if not (home / MANIFEST).is_file():
        return found
    doc = load(home)
    if doc is None:
        return found + [f"{name}: {MANIFEST} is not a JSON object"]
    if doc.get("schema") != SCHEMA:
        found.append(f"{name}: schema must be {SCHEMA}")
    if doc.get("id") != name:
        found.append(f"{name}: id must equal the folder name")
    if not REPOSITORY.fullmatch(str(doc.get("repository", ""))):
        found.append(f"{name}: repository must be owner/name")
    if doc.get("visibility") not in VISIBILITY:
        found.append(f"{name}: visibility must be public or private")
    hosting = doc.get("hosting", "independent")
    if hosting == "native_research":
        if doc.get("repository") != NATIVE_REPOSITORY:
            found.append(f"{name}: native research repository must be {NATIVE_REPOSITORY}")
        if doc.get("visibility") != "public":
            found.append(f"{name}: native research visibility must be public")
        if doc.get("source_path") != f"Projects/{name}":
            found.append(f"{name}: native research source_path must match its home")
        if "pinned_revision" not in doc or doc["pinned_revision"] is not None:
            found.append(f"{name}: native research pinned_revision must be null")
        for key in ("verified_revision", "adopted_revision"):
            if key in doc:
                found.append(f"{name}: native research must not declare {key}")
    elif hosting == "independent":
        if not REVISION.fullmatch(str(doc.get("pinned_revision", ""))):
            found.append(f"{name}: pinned_revision must be a full 40-character commit id")
        if "source_path" in doc:
            found.append(f"{name}: independent project must not declare source_path")
    else:
        found.append(f"{name}: unknown hosting mode")
    verified = _revision_block(doc, "verified_revision", name, found)
    adopted = _revision_block(doc, "adopted_revision", name, found)
    if adopted is not None:
        if verified is None:
            found.append(f"{name}: adopted_revision needs a verified_revision")
        elif adopted.get("revision") != verified.get("revision"):
            found.append(f"{name}: adopted_revision must match the verified revision")
    for key in REQUIRED_TEXT:
        if not isinstance(doc.get(key), str) or not doc[key].strip():
            found.append(f"{name}: {key} must be non-empty text")

    publication = doc.get("publication")
    approved = publication.get("approved_text") if isinstance(publication, dict) else None
    if not isinstance(approved, dict):
        return found + [f"{name}: publication.approved_text must be an object"]
    present = sorted(p.relative_to(home).as_posix() for p in home.rglob("*") if p.is_file())
    for rel in present:
        if rel in NO_APPROVAL_NEEDED:
            continue
        entry = approved.get(rel)
        if not isinstance(entry, dict) or not SHA256.fullmatch(str(entry.get("sha256", ""))):
            found.append(f"{name}: {rel} has no recorded approval (UNAPPROVED_TEXT)")
        elif not entry.get("approved_by") or not entry.get("date"):
            found.append(f"{name}: {rel} approval needs approved_by and date")
        elif entry["sha256"] != sha256(home / rel):
            found.append(f"{name}: {rel} changed since it was approved (TEXT_CHANGED)")
    for rel in sorted(set(approved) - set(present)):
        found.append(f"{name}: approval recorded for missing file {rel}")
    return found


def build(root: Path) -> str:
    """The registry text, from valid manifests only."""
    entries = []
    for home in homes(root):
        doc = load(home)
        if doc is None or doc.get("id") != home.name:
            continue
        entry = {
            "id": doc["id"],
            "name": doc.get("name"),
            "manifest": f"Projects/{home.name}/{MANIFEST}",
            "repository": doc.get("repository"),
            "visibility": doc.get("visibility"),
            "pinned_revision": doc.get("pinned_revision"),
            "status": doc.get("status"),
        }
        if doc.get("hosting") == "native_research":
            entry["hosting"] = doc["hosting"]
            entry["source_path"] = doc.get("source_path")
        for key in ("verified_revision", "adopted_revision"):
            if isinstance(doc.get(key), dict):
                entry[key] = doc[key]
        entries.append(entry)
    doc = {"schema": REGISTRY_SCHEMA, "generated_by": "Projects/Runtime/project_registry.py", "projects": entries}
    return json.dumps(doc, indent=2, ensure_ascii=False) + "\n"


def problems(root: Path) -> list[str]:
    found = [p for home in homes(root) for p in home_problems(home)]
    path = root / REGISTRY
    have = path.read_text(encoding="utf-8") if path.is_file() else None
    if have is None:
        found.append("Registry.json is missing (run write)")
    elif have != build(root):
        found.append("Registry.json is stale or hand-edited (run write)")
    return found


def write(root: Path) -> int:
    (root / REGISTRY).write_text(build(root), encoding="utf-8")
    return len(homes(root))


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else "check"
    root = repo_root()
    if cmd == "write":
        print(f"projects: wrote Registry.json ({write(root)} project home(s))")
        return 0
    if cmd == "check":
        found = problems(root)
        for f in found:
            print(f"PROJECTS {f}")
        print(f"projects: {len(homes(root))} project home(s), {len(found)} problem(s)")
        return 1 if found else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
