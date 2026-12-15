"""Generate the shared-events index, MemberOS/Events/, from the members' approved card rows.

A shared event is an event ID that appears in the approved history of two or more members.
Each gets one file, MemberOS/Events/<event>.json, listing who was there and which approved items
in each home belong to it. The text itself stays in each member's card: the index is a join,
never a second copy, and never hand-edited.

Usage (from the repository root):
  python MemberOS/Runtime/events.py write   # regenerate MemberOS/Events/
  python MemberOS/Runtime/events.py check   # exit 1 if the index is missing, stale or hand-edited
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import member_packet as mp  # noqa: E402
from members import MEMBERS, repo_root  # noqa: E402

EVENTS = Path("MemberOS/Events")
SCHEMA = "memberos.shared-event.v1"
SAFE_EVENT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def build(root: Path) -> dict[str, str]:
    """{file name: content} for every shared event, from delivered (verified) rows only."""
    events: dict[str, dict[str, Any]] = {}
    homes = root / MEMBERS
    for home in sorted(p for p in homes.iterdir() if p.is_dir()) if homes.is_dir() else []:
        ch = mp.characterization(root, home.name)
        for key in mp.PREFIX:
            for row in ch.get(key, []):
                ev = str(row.get("event"))
                e = events.setdefault(ev, {"dates": set(), "members": {}})
                if row.get("date"):
                    e["dates"].add(str(row["date"]))
                e["members"].setdefault(home.name, []).append(row["item_sha256"])
    out = {}
    for ev, e in sorted(events.items()):
        if len(e["members"]) < 2:
            continue
        if not SAFE_EVENT.fullmatch(ev):
            raise SystemExit(f"event id not usable as a file name: {ev!r}")
        doc = {"schema": SCHEMA, "event": ev, "dates": sorted(e["dates"]),
               "members": {m: {"home": f"MemberOS/Members/{m}/", "items": sorted(h)} for m, h in sorted(e["members"].items())},
               "generated_by": "MemberOS/Runtime/events.py"}
        out[f"{ev}.json"] = json.dumps(doc, indent=2, ensure_ascii=False) + "\n"
    return out


def problems(root: Path) -> list[str]:
    want = build(root)
    folder = root / EVENTS
    have = {p.name: p.read_text(encoding="utf-8") for p in folder.glob("*.json")} if folder.is_dir() else {}
    found = [f"missing {n}" for n in sorted(set(want) - set(have))]
    found += [f"not a shared event {n}" for n in sorted(set(have) - set(want))]
    found += [f"stale or hand-edited {n}" for n in sorted(set(want) & set(have)) if want[n] != have[n]]
    return found


def write(root: Path) -> int:
    want = build(root)
    folder = root / EVENTS
    folder.mkdir(parents=True, exist_ok=True)
    for p in folder.glob("*.json"):
        if p.name not in want:
            p.unlink()
    for name, text in want.items():
        (folder / name).write_text(text, encoding="utf-8")
    return len(want)


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else "check"
    root = repo_root()
    if cmd == "write":
        print(f"events: wrote {write(root)} shared event(s)")
        return 0
    if cmd == "check":
        found = problems(root)
        for f in found:
            print(f"EVENTS {f}")
        print(f"events: {len(build(root))} shared event(s), {len(found)} problem(s)")
        return 1 if found else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
