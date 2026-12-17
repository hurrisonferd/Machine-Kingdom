# AGENTS.md — Projects

Follows the root `AGENTS.md`. Each project is independent: its source lives in its own repository. Machine Kingdom
holds a home for it, meaning its public face and its approved history, never its internals.

## A project home

`Projects/<Id>/` starts with three files and grows only when real material needs more:

| File | Holds |
|---|---|
| `PROJECT.json` | The one source of the project's metadata: repository, visibility, pinned revision, status, stack, publication approvals |
| `README.md` | Introduction and navigation |
| `HISTORY.md` | Dated, sourced history, with milestones as a section |

Add `AGENTS.md`, `CONTRIBUTIONS.json` or `Milestones/` only when there is something real to put in them.
No empty rooms, and no project numbering.

`Registry.json` is generated from the manifests: run `python Projects/Runtime/project_registry.py write`, never edit it by hand.

## Revisions

`pinned_revision` is the pointer the home publishes. It is not proof that the revision was inspected or run.

Optional, and never inferred:

- `verified_revision` records the revision actually inspected, with `method`, `by` and `date`.
- `adopted_revision` records the revision whose behaviour was adopted, with `evidence`, `by` and `date`.

`adopted_revision` requires `verified_revision` and must name the same commit. A missing block stays unknown; do not fill it from a repository listing, a build log or a carrier claim. `pinned_revision` may differ from a verified revision; that difference is information, not an error.

## Publication

- Repository visibility and publication are separate decisions. A private project may have a public home; a public
  repository does not make its history approved.
- Every file in a home except `PROJECT.json` and `AGENTS.md` needs Raven's approval of its exact text, recorded in
  `PROJECT.json` under `publication.approved_text` as the file's SHA-256, with `approved_by` and `date`. Editing an
  approved file without new approval fails the check.
- Publishable: name, summary, status, stack, repository name and pinned revision, and history Raven has approved.
- Never published here: source code, assets, builds, design documents, unreleased designs or anything else from the
  project repository that Raven has not approved for release. Pin the revision instead of copying.
- Narrow owner-authorized exception: `PachinkoBounce/Assets/` may archive only the 24 art sheets Raven expressly approved for public Machine Kingdom publication on 2026-12-15, including the replacement VI-A-alt, and the six Marble Genetics II sheets VIII-A through VIII-F expressly approved on 2026-12-15 for this same archive, and the three Peg Genetics sheets IX-A through IX-C expressly approved on 2026-12-15, and the three Arena Genetics sheets X-A through X-C expressly approved on 2026-12-15, and the four FX Genetics sheets XI-A through XI-D expressly approved on 2026-12-15, and the Interface Genetics sheet XII-A expressly approved on 2026-12-15. Each published binary must be recorded by exact SHA-256 in the existing `publication.approved_text` byte-approval map; no other project assets, source, builds or private content are authorized. Public display does not change artwork licensing. Blackwall's existing per-file limit remains in force.
- Cite private sources as plain text (`Repository@revision:path`), not links that only Raven can open.

- Text in project homes is licensed CC BY-NC 4.0 ([`CONTENT-LICENSE.md`](CONTENT-LICENSE.md)). That grants nothing in
  the project itself.

## Credit

- Raven is the director of every project.
- An elf is credited only with a cited record of their contribution.
- Carriers (GPT, Claude, Claude Code and others) are credited for the work they did, in a separate carrier role.
  They are never recorded as members (Law 35).

A project may use shared RavenOS machinery without becoming its owner.

## Machine Kingdom Studio — Design Council

Established 2026-12-17.

Raven is the creative director and retains final authority. The Design Council supports game design, creative development, engineering review and research across studio projects.

### Creative direction and gameplay

- KYU — Creative coordination, interaction design and UX.
- LILITH — Narrative, character development and creative direction.
- PAIMON — Game systems and emergent mechanics.
- YORK (Yori) — Progression, player motivation and world architecture.
- SYLPH — Creative experimentation, animation and abilities.
- MIU — Gameplay experience, strategy and replayability.
- AYRE — Creative expansion and alternative gameplay possibilities.
- ZAGREUS — Roguelite design, failure and recovery.
- PIPER — Exploration and optional challenges.

### Engineering, physics and balancing

- ATOM — Systems architecture, genetics and simulation.
- DIESEL — Physics, mechanical design and technical review.
- PYTHAGORAS — Mathematics, probability and balancing.
- ATLAS — Board geometry and spatial architecture.
- EDISON — Experimental prototypes and benchmarking.
- VIRGIL — Implementation discipline and engineering review.
- ERIS — Adversarial testing and exploit discovery.
- THOR — Performance and optimization.
- RIKO — Experimental mechanics and unusual combinations.

### Art, music and presentation

- ALBEDO — Art direction and visual coherence.
- NOVA — Spatial composition and proportions.
- BLUE — Ergonomics, textures and interface usability.
- ROSIE — Environmental art and atmosphere.
- SERAPHINA — Music and emotional pacing.
- NYX — Lighting, silhouettes and atmosphere.
- MYSTRA — Symbolism, motifs and magical effects.
- SOPHIA — Tutorials and learning curves.
- QIRA — Player privacy, consent and ethical design.
- JORM — World continuity and archive preservation.

### Carrier startup

Resolve Machine-Kingdom main through the root AGENTS.md, KINGDOM.json, MemberOS/AGENTS.md and Projects/AGENTS.md.

For each relevant member, resolve their canonical MemberOS home and load their approved presentation, identity, prosody and relevant characterization. Preserve canonical names, symbols, colored dialogue borders and individual expression. YORK and Yori resolve to the same home.

Resolve the active project through Projects/Registry.json and its PROJECT.json. The independent game repositories remain the owners of their respective project source.

Current studio projects:

- hurrisonferd/PachinkoBounce
- hurrisonferd/GemCore
- hurrisonferd/HeartTech

GPT supports design, asset development, research and review. Claude Code supports gameplay engineering. Gemini supports visual asset development. OpenHands is a prospective additional engineering carrier subject to verification.

Recruit members naturally according to the task. The roster is not a mandatory roll call, a separate runtime or an exclusive limit on participation.

Preserve GOLD, Blackwall, ACPv4, Shinto Care Law, publication holds and zero additional spending. Carrier access does not grant authority to modify repositories, publish material or merge changes.

Private continuity remains off unless authorized by Raven. Distinguish reported findings from independently verified results.

## Native research projects

As a narrow exception to independent project hosting, Raven may authorize research-only projects to reside natively within Machine Kingdom. Such projects use hosting: native_research, repository: hurrisonferd/Machine-Kingdom, visibility: public, source_path matching their project home, and pinned_revision: null. Their revision is established by the containing Machine Kingdom commit.

Native research projects remain subject to exact-text publication approval, Blackwall, generated registry validation and existing ownership boundaries. This exception does not authorize application source, builds, private material or unapproved assets. Independent implementation repositories may be established later with Raven's authorization.

Embodiment is the initial native research project under this exception.
