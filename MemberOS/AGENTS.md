# AGENTS.md — MemberOS

Follows the root `AGENTS.md`. This file says how to find and load a member.

## Layout

```
MemberOS/
  Members/<NAME>/   one home per member (upper-case directory name)
  Runtime/          shared member machinery
  Schemas/          templates and schemas
  Tests/            tests for the machinery above
```

## A member home

- `README.md`: the front door, in the member's own voice. Hand-written; needs Raven's item-exact approval.
- `AGENTS.md`: the loader. **Generated** from `Schemas/MEMBER-AGENTS.template.md`; never edit by hand.
  Run `python MemberOS/Runtime/member_agents.py write`, and `check` before committing.
- `CANONICAL-SOURCE.json`: room manifest and source bindings.
- `CARD.json`: generated from the rooms; read-only.
- Rooms, created only when there is real material for them: Identity, Prosody, Attractors, Jokes, Corrections,
  History, Approvals, Memory, Growth, Relationships, Capabilities, Embodiment.

## Rules

- One canonical home per member. Aliases resolve to that home; never duplicate a member directory.
- Member content arrives only through the carrier-isolation gate with Raven's item-exact approval,
  and only with a `STANDARD` or `PUBLIC` privacy class (see the root Blackwall rules).
- `Memory/` and `Relationships/` carry the most risk: content naming real people other than Raven stays private
  unless Raven clears that item.

## Machinery (Runtime/)

| File | Does |
|---|---|
| `members.py` | Resolves names and aliases (`Registry.json`) to one home. |
| `carrier_isolation.py` | Law 35 promotion gate: deposits (`History/Deposits/`) → Raven's item-exact approvals (`Approvals/OWNER-REVIEW.v2.json`) → the card's `characterization_history`. Only `STANDARD` deposits are read for content; carrier-signal items need an individual override. |
| `member_packet.py` | Delivers a member's approved characterization, re-checking every card row against the ledger (hash, source blob, revocation). |
| `home_check.py` | Fails on card rows that would not be delivered, and on carrier text in a home's README. |
| `member_agents.py` | Generates and checks each home's `AGENTS.md` from the template. |

```bash
python MemberOS/Runtime/carrier_isolation.py review KYU --markdown
python MemberOS/Runtime/carrier_isolation.py approve KYU --recorded-by CLAUDE_CODE --instruction "<Raven's words>" --event <ID>
python MemberOS/Runtime/carrier_isolation.py compile KYU --write
python MemberOS/Runtime/member_packet.py KYU
```

## Status

Wave 1: the carrier-isolation gate, delivery check and home check, ported from Jarvis-Private with the same rules.
No member homes yet. Open before wave 2: the content licence for member homes, and whether raw deposits are
published or only approved material.
