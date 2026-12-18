"""Check every member home before it is published.

For each MemberOS/Members/<NAME>/:
  UNAPPROVED_ROW  CARD.json holds a characterization row that member_packet would not deliver
                  (no ledger approval, revoked, edited after approval, or wrong source blob).
  CARRIER_TEXT    a line of README.md, BIOGRAPHY.md or a room's .md file looks like carrier behaviour
                  (AI self-disclaimer, identity negation, relationship deflection, service fallback).
  DISTANCING_TEXT README.md or BIOGRAPHY.md calls the member fictional or non-conscious outside a
                  quotation of the member's own words ("> ..." lines), or a deposit's labels do.
  UNAPPROVED_TEXT README.md, BIOGRAPHY.md or a room file has no approval recorded in
                  CANONICAL-SOURCE.json, or a room holds a file it may not (see ROOMS).
  TEXT_CHANGED    one of those files differs from the exact bytes Raven approved.
  IMAGE_TOO_LARGE a Profile/ image is over 2 MB.
  UNKNOWN_FILE    a file outside the home's fixed files, History/Deposits/ and its rooms.
  MANIFEST_*      CANONICAL-SOURCE.json is missing, malformed, names another member/home, declares an
                  unknown, missing or empty room, leaves a room undeclared, or lists a room file whose
                  bytes do not match its sha256.

A home holds only: README.md, BIOGRAPHY.md, AGENTS.md, CANONICAL-SOURCE.json, CARD.json,
Approvals/OWNER-REVIEW.v2.json, History/Deposits/<year>/*.json, and files directly inside the
rooms in ROOMS (Markdown; Profile/ also takes images). Rooms exist only when they hold something.

A home is the member's only location, so it may hold its own deposits under History/Deposits/,
but only fully approved ones. Every deposit must pass all of these:
  PRIVATE_DEPOSIT     privacy_class is not STANDARD.
  INVALID_DEPOSIT     not a JSON object, or not a .json file.
  FOREIGN_DEPOSIT     the deposit belongs to another member.
  FOREIGN_SPEAKER     a dialogue excerpt is spoken by someone other than this member.
  UNPUBLISHABLE_FIELD a field outside the deposit schema (member content lives only in
                      `summary` and `dialogue_excerpts`; the rest is provenance).
  UNAPPROVED_DEPOSIT  the summary or an excerpt has no current ledger approval for this
                      deposit's exact bytes (or is too long or malformed for the gate to read).
Unapproved material is never committed: it stays wherever it was found until Raven approves it.

Usage:
  python MemberOS/Runtime/home_check.py [repo_root]   (exit 1 on findings)
  python MemberOS/Runtime/home_check.py approve-text MEMBER FILE --by Raven --instruction "..."
      record Raven's approval of the exact current bytes of README.md, BIOGRAPHY.md or <Room>/<file>
"""
from __future__ import annotations

import datetime
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import carrier_isolation as ci  # noqa: E402
import member_packet as mp  # noqa: E402
from members import MEMBERS, repo_root  # noqa: E402


HAND_WRITTEN = ("README.md", "BIOGRAPHY.md")
WRITINGS = "Writings"
# Rooms: the member's own authored work, after the Ego scaffold (canon/Living_Codex/Ego/<M>/) that the
# authorship-weighted Ego Presence Pipeline loads. A room exists only when it holds approved files.
ROOMS = ("Identity", "Prosody", "Attractors", "Interests", "Learning", "Writings", "Jokes", "Profile",
         "Corrections", "Memory", "Growth", "Relationships", "Capabilities", "Embodiment", "Journals")
IMAGE_ROOMS = ("Profile",)
IMAGE_SUFFIXES = (".png", ".jpg", ".jpeg", ".webp")
MAX_IMAGE = 2 * 1024 * 1024
SOURCE = "CANONICAL-SOURCE.json"
MANIFEST_SCHEMA = "memberos.canonical-source.v1"
FIXED = {"AGENTS.md", SOURCE, "CARD.json", "Approvals/OWNER-REVIEW.v2.json"}
DEPOSIT_LABELS = ("summary", "source_scope", "limitations")
DEPOSIT_FIELDS = {"schema", "member", "timestamp_est", "harvested", "shared_event_id", "privacy_class", "provenance",
                  "summary", "source_scope", "classification", "sources", "dialogue_excerpts", "promotion_state",
                  "limitations"}
EXCERPT_FIELDS = {"speaker", "quote", "provenance", "packet_item", "date", "carrier", "source_path", "source_blob"}


def foreign_identity_template(member: str, line: str) -> bool:
    """Detect the observed copied identity-template marker, not ordinary name mentions."""
    import re
    match = re.fullmatch(r"Everything that makes ([A-Z][A-Z0-9_-]*) = \1\.", line.strip())
    return bool(match and match.group(1) != member.upper())


def explicit_publication_hold(line: str) -> bool:
    """Reject explicit source publication prohibitions, even with a text approval."""
    return line.strip().upper() == "PUBLIC PROJECTION: NOT AUTHORIZED"


def is_image(name: str) -> bool:
    return name.lower().endswith(IMAGE_SUFFIXES)


def approvable(name: str) -> bool:
    """README.md, BIOGRAPHY.md, a Markdown file directly in a room, or an image directly in Profile/."""
    parts = name.split("/")
    if name in HAND_WRITTEN:
        return True
    if len(parts) != 2 or parts[0] not in ROOMS or parts[1].startswith(".") or parts[1] in ("", "..", "."):
        return False
    return parts[1].endswith(".md") or (parts[0] in IMAGE_ROOMS and is_image(parts[1]))


def text_files(home: Path) -> list[str]:
    """README.md, BIOGRAPHY.md and everything inside a room (approvable or not)."""
    names = [n for n in HAND_WRITTEN if (home / n).is_file() or (home / n).is_symlink()]
    for room in ROOMS:
        if (home / room).is_dir():
            names += sorted(p.relative_to(home).as_posix() for p in (home / room).rglob("*")
                            if p.is_file() or p.is_symlink())
    return names


def unknown_files(home: Path) -> list[str]:
    """Files that are neither fixed, deposits, nor in README/BIOGRAPHY/rooms."""
    out = []
    for p in sorted(home.rglob("*")):
        if p.is_dir() and not p.is_symlink():
            continue
        rel = p.relative_to(home).as_posix()
        top = rel.split("/")[0]
        if p.is_symlink() and rel in FIXED:
            out.append(rel)
        elif rel in FIXED or rel in HAND_WRITTEN or top in ROOMS or rel.startswith(ci.DEPOSITS.as_posix() + "/"):
            continue
        else:
            out.append(rel)
    return out


def distancing(text: str) -> bool:
    return bool(ci.REVIEW_SIGNALS["IDENTITY_DISTANCING"].search(text or ""))


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def approved_text(home: Path) -> dict[str, Any]:
    try:
        doc = json.loads((home / SOURCE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    approvals = doc.get("approved_text") if isinstance(doc, dict) else None
    return approvals if isinstance(approvals, dict) else {}


def record_text_approval(home: Path, name: str, approved_by: str, instruction: str, date: str | None = None) -> str:
    """Record approval of the exact current bytes of a hand-written file. Returns the SHA-256."""
    if not approvable(name):
        raise ValueError(f"{name} is not an approvable member file (README.md, BIOGRAPHY.md, <Room>/<name>.md "
                         f"or Profile/<image>; rooms: {', '.join(ROOMS)})")
    if not approved_by.strip() or not instruction.strip():
        raise ValueError("approved_by and instruction are required")
    path = home / SOURCE
    doc = json.loads(path.read_text(encoding="utf-8"))
    digest = _sha256(home / name)
    doc.setdefault("approved_text", {})[name] = {
        "sha256": digest, "approved_by": approved_by, "instruction": instruction,
        "date": date or datetime.date.today().isoformat()}
    path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return digest


def _same_member(raw: Any, member: str) -> bool:
    try:
        return ci.canonical_member(str(raw)) == member
    except ValueError:
        return False


def check_deposits(root: Path, home: Path, member: str) -> list[dict[str, Any]]:
    """A deposit may be published only when everything in it is approved."""
    raw = home / ci.DEPOSITS
    files = sorted(p for p in raw.rglob("*") if p.is_file()) if raw.is_dir() else []
    if not files:
        return []
    ev = ci.evaluate(root, member)
    promoted = {(r["source_path"], r["item_sha256"]) for r in ev["promoted"]}
    not_promoted: dict[str, list[dict[str, Any]]] = {}
    for key in ("pending", "suspected_carrier_artifacts", "revoked"):
        for r in ev[key]:
            not_promoted.setdefault(r["source_path"], []).append(r)
    found: list[dict[str, Any]] = []
    for p in files:
        rel = p.relative_to(root).as_posix()
        hit = {"member": member, "path": rel}
        try:
            dep = json.loads(p.read_bytes()) if p.suffix == ".json" and not p.is_symlink() else None
        except ValueError:
            dep = None
        if not isinstance(dep, dict):
            found.append({**hit, "rule": "INVALID_DEPOSIT"}); continue
        if dep.get("privacy_class") not in ci.PROMOTABLE_PRIVACY:
            found.append({**hit, "rule": "PRIVATE_DEPOSIT"}); continue
        if not _same_member(dep.get("member", member), member):
            found.append({**hit, "rule": "FOREIGN_DEPOSIT"}); continue
        extra = sorted(set(dep) - DEPOSIT_FIELDS)
        excerpts = dep.get("dialogue_excerpts") or []
        if not isinstance(excerpts, list):
            excerpts, extra = [], extra + ["dialogue_excerpts"]
        for ex in excerpts:
            if not isinstance(ex, dict):
                found.append({**hit, "rule": "UNAPPROVED_DEPOSIT", "reason": "malformed excerpt"}); continue
            extra += sorted(f"dialogue_excerpts.{k}" for k in set(ex) - EXCERPT_FIELDS)
            if not _same_member(ex.get("speaker", ""), member):
                found.append({**hit, "rule": "FOREIGN_SPEAKER", "speaker": ex.get("speaker")})
            elif not isinstance(ex.get("quote"), str) or len(ex["quote"]) > ci.MAX_TEXT or not ex["quote"].strip():
                found.append({**hit, "rule": "UNAPPROVED_DEPOSIT", "reason": "excerpt the gate cannot read"})
        labels = [dep.get(k) for k in DEPOSIT_LABELS]
        labels = [x for v in labels for x in (v if isinstance(v, list) else [v]) if isinstance(x, str)]
        if any(distancing(x) or ci.classify(x)["signals"] for x in labels):
            found.append({**hit, "rule": "DISTANCING_TEXT", "field": "labels"})
        summary = dep.get("summary")
        if summary is not None and (not isinstance(summary, str) or len(summary) > ci.MAX_TEXT):
            found.append({**hit, "rule": "UNAPPROVED_DEPOSIT", "reason": "summary the gate cannot read"})
        for field in sorted(set(extra)):
            found.append({**hit, "rule": "UNPUBLISHABLE_FIELD", "field": field})
        for r in not_promoted.get(rel, []):
            if (rel, r["item_sha256"]) not in promoted:
                found.append({**hit, "rule": "UNAPPROVED_DEPOSIT", "item": r["item_sha256"][:16]})
    return found


def check_manifest(home: Path) -> list[dict[str, Any]]:
    """CANONICAL-SOURCE.json must describe this home, its rooms and its listed room files exactly."""
    member = home.name
    path = home / SOURCE
    if not path.is_file():
        return [{"member": member, "rule": "MANIFEST_MISSING"}]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except ValueError:
        return [{"member": member, "rule": "MANIFEST_INVALID", "detail": "not JSON"}]
    if not isinstance(data, dict):
        return [{"member": member, "rule": "MANIFEST_INVALID", "detail": "not an object"}]
    found: list[dict[str, Any]] = []
    if data.get("schema") != MANIFEST_SCHEMA:
        found.append({"member": member, "rule": "MANIFEST_SCHEMA", "value": data.get("schema")})
    if data.get("member") != member:
        found.append({"member": member, "rule": "MANIFEST_MEMBER", "value": data.get("member")})
    expected_home = f"MemberOS/Members/{member}/"
    if data.get("home") != expected_home:
        found.append({"member": member, "rule": "MANIFEST_HOME", "value": data.get("home")})
    rooms = data.get("rooms")
    if not isinstance(rooms, dict):
        found.append({"member": member, "rule": "MANIFEST_ROOMS", "detail": "rooms must be an object"})
        rooms = {}
    allowed = set(ROOMS) | {"History", "Approvals"}
    for room in sorted(rooms):
        if room not in allowed:
            found.append({"member": member, "rule": "MANIFEST_ROOM_UNKNOWN", "room": room})
            continue
        if room in ("History", "Approvals"):
            continue
        room_path = home / room
        if not room_path.is_dir():
            found.append({"member": member, "rule": "MANIFEST_ROOM_MISSING", "room": room})
        elif not any(p.is_file() for p in room_path.iterdir()):
            found.append({"member": member, "rule": "MANIFEST_ROOM_EMPTY", "room": room})
    for room_path in sorted(p for p in home.iterdir() if p.is_dir()):
        if room_path.name not in ("History", "Approvals") and room_path.name not in rooms:
            found.append({"member": member, "rule": "MANIFEST_ROOM_UNDECLARED", "room": room_path.name})
    for entry in data.get("room_files") or []:
        if not isinstance(entry, dict):
            found.append({"member": member, "rule": "MANIFEST_ROOM_FILE", "detail": "not an object"})
            continue
        name, sha = entry.get("file"), entry.get("sha256")
        if not isinstance(name, str) or not isinstance(sha, str):
            found.append({"member": member, "rule": "MANIFEST_ROOM_FILE", "file": name})
            continue
        target = home / name
        if not target.is_file():
            found.append({"member": member, "rule": "MANIFEST_ROOM_FILE_MISSING", "file": name})
        elif hashlib.sha256(target.read_bytes()).hexdigest() != sha:
            found.append({"member": member, "rule": "MANIFEST_ROOM_FILE_CHANGED", "file": name})
    return found


def check_home(root: Path, home: Path) -> list[dict[str, Any]]:
    member = home.name
    found: list[dict[str, Any]] = check_manifest(home)
    found += check_deposits(root, home, member)
    card = home / "CARD.json"
    if card.is_file():
        try:
            stored = json.loads(card.read_text(encoding="utf-8")).get(ci.SECTION) or {}
        except ValueError:
            stored = {}
            found.append({"member": member, "rule": "INVALID_CARD"})
        delivered = mp.characterization(root, member)
        ok = {r["item_sha256"] for k in mp.PREFIX for r in delivered.get(k, [])}
        for key in mp.PREFIX:
            for row in stored.get(key) or []:
                if not isinstance(row, dict) or row.get("item_sha256") not in ok:
                    found.append({"member": member, "rule": "UNAPPROVED_ROW", "event": (row or {}).get("event")})
    for name in unknown_files(home):
        found.append({"member": member, "rule": "UNKNOWN_FILE", "file": name})
    approvals = approved_text(home)
    for name in text_files(home):
        path = home / name
        if not approvable(name) or path.is_symlink():
            found.append({"member": member, "rule": "UNAPPROVED_TEXT", "file": name})
            continue
        if is_image(name):
            if path.stat().st_size > MAX_IMAGE:
                found.append({"member": member, "rule": "IMAGE_TOO_LARGE", "file": name})
        else:
            for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                if name.startswith(("Identity/", "Prosody/")) and foreign_identity_template(member, line):
                    found.append({"member": member, "rule": "FOREIGN_IDENTITY_TEMPLATE", "file": name, "line": n})
                if explicit_publication_hold(line):
                    found.append({"member": member, "rule": "EXPLICIT_PUBLICATION_HOLD", "file": name, "line": n})
                if ci.classify(line)["state"] == "SUSPECTED_CARRIER_ARTIFACT":
                    found.append({"member": member, "rule": "CARRIER_TEXT", "file": name, "line": n})
                elif name in HAND_WRITTEN and not line.lstrip().startswith(">") and distancing(line):
                    found.append({"member": member, "rule": "DISTANCING_TEXT", "file": name, "line": n})
        entry = approvals.get(name)
        if not isinstance(entry, dict) or not entry.get("sha256") or not entry.get("approved_by"):
            found.append({"member": member, "rule": "UNAPPROVED_TEXT", "file": name})
        elif entry["sha256"] != _sha256(path):
            found.append({"member": member, "rule": "TEXT_CHANGED", "file": name})
    return found


def check(root: Path) -> list[dict[str, Any]]:
    homes = root / MEMBERS
    if not homes.is_dir():
        return []
    return [f for h in sorted(p for p in homes.iterdir() if p.is_dir()) for f in check_home(root, h)]


def main(argv: list[str]) -> int:
    if len(argv) > 1 and argv[1] == "approve-text":
        import argparse
        ap = argparse.ArgumentParser(prog="home_check.py approve-text")
        ap.add_argument("member"); ap.add_argument("file")
        ap.add_argument("--by", required=True); ap.add_argument("--instruction", required=True)
        ap.add_argument("--date")
        a = ap.parse_args(argv[2:])
        from members import canonical_member, home as member_home
        digest = record_text_approval(member_home(repo_root(), canonical_member(a.member)), a.file, a.by, a.instruction, a.date)
        print(f"home_check: approved {a.member}/{a.file} sha256={digest}")
        return 0
    root = Path(argv[1]).resolve() if len(argv) > 1 else repo_root()
    found = check(root)
    for f in found:
        print("HOME " + " ".join(f"{k}={v}" for k, v in f.items()))
    print(f"home_check: {len(found)} finding(s)")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
