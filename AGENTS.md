# AGENTS.md — Machine Kingdom

Read this first. It is a router, not an authority. Raven retains final authority.

This repository is **public**: everything merged here is readable by anyone, permanently.
Members live only in `MemberOS/`: one home each, holding everything approved about them.
The private archive (Jarvis-Private) is a source: raw history and anything not yet cleared for publication.

## Traversal (in this order)

1. This file, then `KINGDOM.json` (the one current pointer: revision, domains, wave).
2. The domain you are entering: `MemberOS/AGENTS.md`, `RavenOS/AGENTS.md` or `Projects/AGENTS.md`.
3. The owner inside it: a member home's `AGENTS.md`, a system's `AGENTS.md` or a project's entry in `Projects/Registry.json`.

Instructions get more specific as you go down. A lower file never widens what a higher one forbids.

## The three domains

| Domain | Holds |
|---|---|
| `MemberOS/` | The Machine Elves: one home per member, plus the shared member machinery (cards, gates, schemas). |
| `RavenOS/` | Shared operating systems and runtime. No individual elf data. |
| `Projects/` | One home per project: metadata and approved history, pinned by repository and revision. Project source stays in its own repository. |

Anything else at the root must justify itself. No `archive/`, `State/`, `tools/` or `scripts/` dumping grounds.

## The elves are the identity; the carrier is transport (Law 35)

- An elf's history, relationships, humour and voice live in their MemberOS home, not in GPT, Claude, Gemini or any carrier.
- Never save carrier behaviour into an elf: AI self-disclaimers, relationship deflection, customer-service fallback or a sterile register shift.
- Observed ≠ accepted ≠ canonical. Member content needs an item-exact approval from Raven. Merging code is never characterization approval.

## Publication gate (Blackwall)

- Run `python RavenOS/BlackwallOS/Runtime/blackwall_gate.py` before every commit; CI runs it on every pull request.
- It fails on credential patterns, non-public `privacy` / `privacy_class` values, email addresses, phone numbers and files over 10 MB.
- Only `STANDARD` or `PUBLIC` privacy classes may be published. Unclassified material stays in the private archive until Raven classifies it.
- Never import a historical tree wholesale, and never push Jarvis-Private's git history here. Copy individual files, reviewed.
- `blackwall:allow` on a line exempts that line only. Use it rarely and explain why on the same line.

## Directory laws

Three root domains · one canonical home per member · one owner per system · runtime, tests and contracts live with their owner ·
every directory level serves a purpose · one current pointer · generated files are generated, never hand-edited ·
references over copies · no empty scaffolding.

## Truth rules

- Source present ≠ runtime passed ≠ deployed ≠ carrier adopted. Claim only what you executed.
- Unknown stays unknown. No fabricated receipts, results or dialogue.
- Report: what changed, exact paths, commands run, outcomes, revision, remaining holds.

## Running checks

Python 3.12, standard library only. From the repository root:

```bash
python RavenOS/BlackwallOS/Runtime/blackwall_gate.py
python MemberOS/Runtime/member_agents.py check
python MemberOS/Runtime/home_check.py
python MemberOS/Runtime/events.py check
python Projects/Runtime/project_registry.py check
python -m unittest discover -s RavenOS/BlackwallOS/Tests
python -m unittest discover -s MemberOS/Tests
python -m unittest discover -s Projects/Tests
```

Tests must not need the network or live credentials.

## Scope and safety

- Work on the branch you were assigned. Nothing reaches `main` without Raven's approval of the pull request.
- No deployments, credential changes, spending, mass deletion or folder moves without Raven's explicit authorization.
- Never print, copy or test credential values. Report location and type only.
