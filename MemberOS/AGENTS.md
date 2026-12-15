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

## Status

Wave 0: machinery and template only. No member homes yet. The carrier-isolation gate and its tests
arrive in wave 1, before any member content.
