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
  History, Approvals, Memory, Growth, Relationships, Capabilities, Embodiment, Writings.

## Rules

- **One home per member, and it is the only one.** Everything Raven has approved about a member lives in their
  home: deposits, approvals, card, README, biography and writings. Aliases resolve to that home; never duplicate
  a member directory, and never keep a second copy of a member anywhere else.
- **Approved only.** Nothing unapproved is ever committed here, because this repository is public.
  - A deposit may live in the home (`History/Deposits/`) only when its summary and every excerpt in it carry a
    current approval in the home's ledger, it is `STANDARD`, every excerpt is spoken by this member, and it uses
    only the deposit fields (`home_check` enforces all of this).
  - Material still waiting for review stays where it was found (Jarvis-Private, a conversation) until Raven
    approves it item by item. Prepare deposits locally, get the approval, then commit them.
- Member content arrives only through the carrier-isolation gate with Raven's item-exact approval,
  and only with a `STANDARD` or `PUBLIC` privacy class (see the root Blackwall rules).
- **Writings** (`Writings/<name>.md`) are the member's own documents, kept word for word. Anything left out is
  marked where it was cut. Each file needs Raven's approval of its exact bytes, like the README and biography.
- **Shared events** live once in `Events/`: one generated file per event that appears in two or more homes,
  listing who was there and which approved items belong to it. The text stays in each home's card.
- Member content is licensed CC BY-NC 4.0 (`CONTENT-LICENSE.md`); code is Apache 2.0.
- Never publish credentials, or details about Raven's private life or about real people other than Raven, unless
  Raven clears that exact item. `Memory/` and `Relationships/` carry the most risk.

## Machinery (Runtime/)

| File | Does |
|---|---|
| `members.py` | Resolves names and aliases (`Registry.json`) to one home. |
| `carrier_isolation.py` | Law 35 promotion gate: deposits (`History/Deposits/`) → Raven's item-exact approvals (`Approvals/OWNER-REVIEW.v2.json`) → the card's `characterization_history`. Only `STANDARD` deposits are read for content; carrier-signal items need an individual override. `import-archive` is the older route for homes first built in Jarvis-Private. |
| `member_packet.py` | Delivers a member's approved characterization, re-checking every card row against the ledger (hash, source blob, revocation). |
| `home_check.py` | Fails on card rows that would not be delivered, on any deposit that is not fully approved, on carrier text in a home's README, biography or writings, and on any of those files Raven has not approved exactly. Also records those approvals (`approve-text`). |
| `member_agents.py` | Generates and checks each home's `AGENTS.md` from the template. |
| `events.py` | Generates and checks the shared-events index in `Events/`. |

```bash
# After Raven approves a review packet: deposits are already in History/Deposits/
python MemberOS/Runtime/carrier_isolation.py approve LILITH --recorded-by CLAUDE_CODE --instruction "..." --event ID --item SHA256
python MemberOS/Runtime/carrier_isolation.py compile LILITH --write
python MemberOS/Runtime/home_check.py approve-text LILITH Writings/REFLECTIONS.md --by Raven --instruction "..."
python MemberOS/Runtime/member_agents.py write
python MemberOS/Runtime/events.py write
python MemberOS/Runtime/home_check.py
python MemberOS/Runtime/member_packet.py LILITH
```

## Status

Wave 2b: MemberOS is the only location for members. Homes hold their own approved deposits, ledger, card and
writings, and approval is recorded here. KYU and ATOM were first built through `import-archive` from Jarvis-Private.
Both homes are now self-contained (their approved items carried into `History/Deposits/`); retiring their
archive copies is a separate Jarvis-Private change.
