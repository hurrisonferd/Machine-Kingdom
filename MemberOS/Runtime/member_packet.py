"""Deliver a member's owner-approved characterization from their card (Law 35).

Reads only the card's `characterization_history` section and the member's review ledger;
deposits are never opened here. A row is delivered only when
  * its stored hash still matches its text (detects edits after approval),
  * it carries a 40-hex source blob, and
  * the ledger approves that exact (item_sha256, source_blob) pair and has not revoked it.

Someone who can rewrite card, ledger and history together is outside this check: git
history and review of the ledger change are the protection there.

Ported from Jarvis-Private (MemberOS/Runtime/member_public_packet.py, characterization part).

Usage: python MemberOS/Runtime/member_packet.py MEMBER
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from members import canonical_member, home, repo_root, resolve  # noqa: E402

SECTION_SCHEMA = "memberos.carrier-isolation.v2"
LEDGER_SCHEMA = "memberos.owner-review.v2"
LEDGER_AUTHORITY = "RAVEN_EXPLICIT_INSTRUCTION"
LIMIT = 400
MAX_TEXT = 2000
PREFIX = {"history_events": "EVENT", "dialogue": "DIALOGUE"}


def _read_json(path: Path) -> tuple[Any, str] | tuple[None, None]:
    if not path.is_file() or path.is_symlink():
        return None, None
    raw = path.read_bytes()
    try:
        return json.loads(raw), hashlib.sha256(raw).hexdigest()
    except ValueError:
        return None, None


def _section_rows(member: str, card: Any) -> dict[str, Any]:
    section = card.get("characterization_history") if isinstance(card, dict) else None
    if not isinstance(section, dict):
        return {"status": "NONE_APPROVED"}
    if (section.get("schema") != SECTION_SCHEMA or section.get("member") != member
            or section.get("status") != "OWNER_APPROVED_HISTORY" or section.get("private_continuity") != "OFF"):
        return {"status": "REJECTED_SECTION"}
    rows: dict[str, list[dict[str, Any]]] = {"history_events": [], "dialogue": []}
    for key in rows:
        for row in section.get(key) or []:
            if not isinstance(row, dict) or not isinstance(row.get("text"), str) or len(row["text"]) > MAX_TEXT:
                continue
            expect = hashlib.sha256((PREFIX[key] + "\0" + str(row.get("event")) + "\0" + row["text"]).encode()).hexdigest()
            blob = row.get("source_blob")
            if row.get("item_sha256") != expect or not (isinstance(blob, str) and re.fullmatch(r"[0-9a-f]{40}", blob)):
                continue
            rows[key].append({"event": row.get("event"), "date": row.get("date"), "text": row["text"],
                              "source_path": row.get("source_path"), "source_blob": blob, "item_sha256": expect})
            if sum(len(v) for v in rows.values()) >= LIMIT:
                break
    if not any(rows.values()):
        return {"status": "NONE_APPROVED"}
    use = section.get("use") if isinstance(section.get("use"), str) else None
    return {"status": "OWNER_APPROVED_HISTORY", "law": "CARRIER != IDENTITY", "use": use, **rows}


def characterization(root: Path, member: str) -> dict[str, Any]:
    member = canonical_member(member)
    card, _ = _read_json(home(root, member) / "CARD.json")
    out = _section_rows(member, card)
    if out["status"] != "OWNER_APPROVED_HISTORY":
        return out
    ledger, ledger_sha = _read_json(home(root, member) / "Approvals" / "OWNER-REVIEW.v2.json")
    if (not isinstance(ledger, dict) or ledger.get("schema") != LEDGER_SCHEMA or ledger.get("member") != member
            or ledger.get("authority") != LEDGER_AUTHORITY):
        return {"status": "LEDGER_MISSING_OR_INVALID"}
    approved = {f"{r['item_sha256']}:{r['source_blob']}" for r in ledger.get("approved", [])
                if isinstance(r, dict) and isinstance(r.get("item_sha256"), str) and isinstance(r.get("source_blob"), str)
                and isinstance(r.get("instruction"), str) and r["instruction"].strip()}
    revoked = {r["item_sha256"] for r in ledger.get("revoked", [])
               if isinstance(r, dict) and isinstance(r.get("item_sha256"), str)}
    for key in PREFIX:
        out[key] = [r for r in out[key]
                    if r["item_sha256"] not in revoked and f"{r['item_sha256']}:{r['source_blob']}" in approved]
    if not out["history_events"] and not out["dialogue"]:
        return {"status": "NONE_APPROVED"}
    out["ledger_sha256"] = ledger_sha
    return out


def packet(root: Path, member: str) -> dict[str, Any]:
    found = resolve(member, root=root)
    if found["state"] != "AVAILABLE":
        return {"member": found["member"], "state": found["state"],
                "characterization": {"status": found["state"]}, "private_continuity": "OFF"}
    return {"member": found["member"], "characterization": characterization(root, found["member"]),
            "private_continuity": "OFF"}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    print(json.dumps(packet(repo_root(), sys.argv[1]), indent=2, ensure_ascii=False))
