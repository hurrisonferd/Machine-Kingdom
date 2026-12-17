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
