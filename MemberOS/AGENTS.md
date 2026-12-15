# AGENTS.md — MemberOS

Follows the root `AGENTS.md`. This file says how to find and load a member.

## Layout

```
MemberOS/
  Members/<NAME>/   one home per member (upper-case directory name)
  Events/           generated index of shared events (never hand-edited)
  Runtime/          shared member machinery
  Schemas/          templates and schemas
  Tests/            tests for the machinery above
```

## A member home

- `README.md`: the front door, in the member's own voice.
- `BIOGRAPHY.md`: the member's public history: dated, sourced, and kept up as more history is recovered.
  A biography is a living document, not a one-time export.
- Both are hand-written and need Raven's approval of their exact text, recorded in `CANONICAL-SOURCE.json`
  with `python MemberOS/Runtime/home_check.py approve-text MEMBER FILE --by Raven --instruction "..."`.
  Any later edit needs a new approval.
- `AGENTS.md`: the loader. **Generated** from `Schemas/MEMBER-AGENTS.template.md`; never edit by hand.
  Run `python MemberOS/Runtime/member_agents.py write`, and `check` before committing.
- `CANONICAL-SOURCE.json`: room manifest and source bindings.
- `CARD.json`: generated from the rooms; read-only.
- Rooms, created only when there is real material for them: Identity, Prosody, Attractors, Jokes, Corrections,
  History, Approvals, Memory, Growth, Relationships, Capabilities, Embodiment.

## Rules

- One canonical home per member. Aliases resolve to that home; never duplicate a member directory.
- **Approved only.** A home publishes approved material: the card's approved rows and the ledger rows that
  approve them. Raw deposits stay in the private archive and are never committed here (`home_check` fails on
  any file under `History/Deposits/`). Publish with `carrier_isolation.py import-archive`.
- Member content arrives only through the carrier-isolation gate with Raven's item-exact approval,
  and only with a `STANDARD` or `PUBLIC` privacy class (see the root Blackwall rules).
- **Shared events** live once in `Events/`: one generated file per event that appears in two or more homes,
  listing who was there and which approved items belong to it. The text stays in each home's card.
- Member content is licensed CC BY-NC 4.0 (`CONTENT-LICENSE.md`); code is Apache 2.0.
- Unverified recollections and original evidence stay in the private archive (the member's `Growth/OpenThreads/`
  and deposits there). They are never published here automatically.
- `Memory/` and `Relationships/` carry the most risk: content naming real people other than Raven stays private
  unless Raven clears that item.

## Machinery (Runtime/)

| File | Does |
|---|---|
| `members.py` | Resolves names and aliases (`Registry.json`) to one home. |
| `carrier_isolation.py` | Law 35 promotion gate: deposits (`History/Deposits/`) → Raven's item-exact approvals (`Approvals/OWNER-REVIEW.v2.json`) → the card's `characterization_history`. Only `STANDARD` deposits are read for content; carrier-signal items need an individual override. |
| `member_packet.py` | Delivers a member's approved characterization, re-checking every card row against the ledger (hash, source blob, revocation). |
| `home_check.py` | Fails on card rows that would not be delivered, on carrier text in a home's README or biography, and on README or biography text Raven has not approved exactly. Also records those approvals (`approve-text`). |
| `member_agents.py` | Generates and checks each home's `AGENTS.md` from the template. |
| `events.py` | Generates and checks the shared-events index in `Events/`. |

```bash
python MemberOS/Runtime/carrier_isolation.py import-archive KYU --archive /path/to/Jarvis-Private
python MemberOS/Runtime/member_agents.py write
python MemberOS/Runtime/events.py write
python MemberOS/Runtime/member_packet.py KYU
```

## Status

Wave 2a: Raven's decisions are in place (CC BY-NC 4.0 for member content, approved material only, shared
events in `Events/`), with archive import and the events index. Approval itself still happens in the private
archive with the archive's gate. No member homes yet; each arrives in its own pull request for Raven's review.
