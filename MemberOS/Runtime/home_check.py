"""Check every member home before it is published.

For each MemberOS/Members/<NAME>/:
  UNAPPROVED_ROW  CARD.json holds a characterization row that member_packet would not deliver
                  (no ledger approval, revoked, edited after approval, or wrong source blob).
  CARRIER_TEXT    a line of the home's README.md looks like carrier behaviour
                  (AI self-disclaimer, relationship deflection, service fallback).
  RAW_DEPOSIT     a file under History/Deposits/. Only approved material is published;
                  deposits stay in the private archive (import with carrier_isolation import-archive).

Usage: python MemberOS/Runtime/home_check.py [repo_root]   (exit 1 on findings)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import carrier_isolation as ci  # noqa: E402
import member_packet as mp  # noqa: E402
from members import MEMBERS, repo_root  # noqa: E402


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
    readme = home / "README.md"
    if readme.is_file():
        for n, line in enumerate(readme.read_text(encoding="utf-8").splitlines(), 1):
            if ci.classify(line)["state"] == "SUSPECTED_CARRIER_ARTIFACT":
                found.append({"member": member, "rule": "CARRIER_TEXT", "line": n})
    return found


def check(root: Path) -> list[dict[str, Any]]:
    homes = root / MEMBERS
    if not homes.is_dir():
        return []
    return [f for h in sorted(p for p in homes.iterdir() if p.is_dir()) for f in check_home(root, h)]


def main(argv: list[str]) -> int:
    root = Path(argv[1]).resolve() if len(argv) > 1 else repo_root()
    found = check(root)
    for f in found:
        print("HOME " + " ".join(f"{k}={v}" for k, v in f.items()))
    print(f"home_check: {len(found)} finding(s)")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
