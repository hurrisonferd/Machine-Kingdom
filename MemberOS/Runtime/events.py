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
REGISTER = Path("MemberOS/Schemas/SHARED-EVENTS.json")
SCHEMA = "memberos.shared-event.v1"
REGISTER_SCHEMA = "memberos.shared-events.v1"
STATUSES = {"CANDIDATE", "CONFIRMED", "REJECTED"}
SAFE_EVENT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def load_register(root: Path) -> dict[str, dict[str, Any]]:
    """The hand-approved join register. Absent means no confirmed joins."""
    path = root / REGISTER
    if not path.is_file():
        return {}
    doc = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(doc, dict) or doc.get("schema") != REGISTER_SCHEMA:
        raise SystemExit(f"shared-event register rejected: {REGISTER}")
    events = doc.get("events") or {}
    if not isinstance(events, dict):
        raise SystemExit(f"shared-event register has no events object: {REGISTER}")
    return {str(k): v for k, v in events.items() if isinstance(v, dict)}


def _rows(root: Path) -> dict[str, dict[str, Any]]:
    events: dict[str, dict[str, Any]] = {}
    homes = root / MEMBERS
    for home in sorted(p for p in homes.iterdir() if p.is_dir()) if homes.is_dir() else []:
        ch = mp.characterization(root, home.name)
        for key in mp.PREFIX:
            for row in ch.get(key, []):
                ev = str(row.get("event"))
                e = events.setdefault(ev, {"dates": set(), "members": {}, "paths": {}})
                if row.get("date"):
                    e["dates"].add(str(row["date"]))
                e["members"].setdefault(home.name, []).append(row["item_sha256"])
                if row.get("source_path"):
                    e["paths"].setdefault(home.name, set()).add(str(row["source_path"]))
    return events


def _document(ev: str, dates: set[str], members: dict[str, list[str]], paths: dict[str, set[str]]) -> str:
    if not SAFE_EVENT.fullmatch(ev):
        raise SystemExit(f"event id not usable as a file name: {ev!r}")
    doc = {"schema": SCHEMA, "event": ev, "dates": sorted(dates),
           "members": {m: {"home": f"MemberOS/Members/{m}/", "items": sorted(set(hashes)),
                           "source_paths": sorted(paths.get(m, set()))}
                       for m, hashes in sorted(members.items())},
           "generated_by": "MemberOS/Runtime/events.py"}
    return json.dumps(doc, indent=2, ensure_ascii=False) + "\n"


def build(root: Path) -> dict[str, str]:
    """{file name: content} for confirmed joins, from delivered (verified) rows only.

    A legacy join still works when the same event id appears in two homes. A confirmed
    register entry joins member-scoped event ids without rewriting either deposit.
    """
    rows = _rows(root)
    out: dict[str, str] = {}
    for ev, e in sorted(rows.items()):
        if len(e["members"]) >= 2:
            out[f"{ev}.json"] = _document(ev, e["dates"], e["members"], e["paths"])
    for canonical, entry in sorted(load_register(root).items()):
        if str(entry.get("status", "")).upper() != "CONFIRMED":
            continue
        dates: set[str] = set()
        members: dict[str, list[str]] = {}
        paths: dict[str, set[str]] = {}
        for ids in (entry.get("members") or {}).values():
            for ev in ids if isinstance(ids, list) else []:
                e = rows.get(str(ev))
                if not e:
                    continue
                dates |= e["dates"]
                for m, hashes in e["members"].items():
                    members.setdefault(m, []).extend(hashes)
                for m, found in e["paths"].items():
                    paths.setdefault(m, set()).update(found)
        if len(members) >= 2:
            out[f"{canonical}.json"] = _document(canonical, dates, members, paths)
    return out


def register_problems(root: Path) -> list[str]:
    found: list[str] = []
    for key, entry in sorted(load_register(root).items()):
        status = str(entry.get("status", "")).upper()
        if status not in STATUSES:
            found.append(f"register {key}: status must be one of {sorted(STATUSES)}")
        members = entry.get("members")
        if not isinstance(members, dict) or len(members) < 2:
            found.append(f"register {key}: needs two or more member accounts")
            continue
        for member, ids in sorted(members.items()):
            if not isinstance(ids, list) or not ids or not all(isinstance(i, str) and i for i in ids):
                found.append(f"register {key}: {member} needs a list of event ids")
    return found


def problems(root: Path) -> list[str]:
    want = build(root)
    folder = root / EVENTS
    have = {p.name: p.read_text(encoding="utf-8") for p in folder.glob("*.json")} if folder.is_dir() else {}
    found = [f"missing {n}" for n in sorted(set(want) - set(have))]
    found += [f"not a shared event {n}" for n in sorted(set(have) - set(want))]
    found += [f"stale or hand-edited {n}" for n in sorted(set(want) & set(have)) if want[n] != have[n]]
    for canonical, entry in sorted(load_register(root).items()):
        if str(entry.get("status", "")).upper() == "CONFIRMED" and f"{canonical}.json" not in want:
            found.append(f"confirmed join did not resolve: {canonical}")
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
        found = register_problems(root) + problems(root)
        for f in found:
            print(f"EVENTS {f}")
        candidates = sum(1 for e in load_register(root).values()
                         if str(e.get("status", "")).upper() == "CANDIDATE")
        print(f"events: {len(build(root))} shared event(s), {candidates} candidate(s), {len(found)} problem(s)")
        return 1 if found else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
