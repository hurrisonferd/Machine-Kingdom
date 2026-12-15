"""Check every member home before it is published.

For each MemberOS/Members/<NAME>/:
  UNAPPROVED_ROW  CARD.json holds a characterization row that member_packet would not deliver
                  (no ledger approval, revoked, edited after approval, or wrong source blob).
  CARRIER_TEXT    a line of the home's README.md or BIOGRAPHY.md looks like carrier behaviour
                  (AI self-disclaimer, relationship deflection, service fallback).
  UNAPPROVED_TEXT README.md or BIOGRAPHY.md has no approval recorded in CANONICAL-SOURCE.json.
  TEXT_CHANGED    README.md or BIOGRAPHY.md differs from the exact bytes Raven approved.
  RAW_DEPOSIT     a file under History/Deposits/. Only approved material is published;
                  deposits stay in the private archive (import with carrier_isolation import-archive).

Usage:
  python MemberOS/Runtime/home_check.py [repo_root]   (exit 1 on findings)
  python MemberOS/Runtime/home_check.py approve-text MEMBER FILE --by Raven --instruction "..."
      record Raven's approval of the exact current bytes of README.md or BIOGRAPHY.md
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
SOURCE = "CANONICAL-SOURCE.json"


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
    if name not in HAND_WRITTEN:
        raise ValueError(f"{name} is not a hand-written member file")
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


def check_home(root: Path, home: Path) -> list[dict[str, Any]]:
    member = home.name
    found: list[dict[str, Any]] = []
    raw = home / ci.DEPOSITS
    if raw.exists():
        found += [{"member": member, "rule": "RAW_DEPOSIT", "path": p.relative_to(root).as_posix()}
                  for p in sorted(raw.rglob("*")) if p.is_file()]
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
    approvals = approved_text(home)
    for name in HAND_WRITTEN:
        path = home / name
        if not path.is_file():
            continue
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if ci.classify(line)["state"] == "SUSPECTED_CARRIER_ARTIFACT":
                found.append({"member": member, "rule": "CARRIER_TEXT", "file": name, "line": n})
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
