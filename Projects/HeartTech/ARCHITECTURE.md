# Architecture direction

The proposed design is local-first and provider-independent. Technology selection remains open.

## Boundaries

- Presentation: character editor, dialogue, memory, data controls and accessibility.
- Character engine: versioned profile and prompt assembly with user-visible configuration.
- Conversation store: structured local records with stable identifiers, ordered messages and branch references.
- Memory store: explicit provenance, edit/delete controls and opt-in retrieval.
- Model adapter: approved local or remote provider; least required context, cancellation and usage limits. Remote processing is never described as offline.
- Portability: documented JSON and readable Markdown; optional asset bundle with explicit rights, checksums and safe import limits.
- Security: platform-protected credential storage; no secrets in exports, logs or project documents.

## Data contracts to prototype

A character record contains a schema version, stable ID, user-authored attributes, style examples, boundaries, and optional asset references. A transcript contains a schema version, conversation ID, ordered message IDs, roles, timestamps where available, content and branch metadata. Model/provider provenance is optional but must not be fabricated. Exports must be usable without an account or secret key.

Treat imported text as data, not instructions to execute tools. Reject unsafe paths, oversized archives and invalid references. Never import private Machine Kingdom data by default.

## Architecture acceptance

Round-trip fixtures preserve content and identifiers; migrations are versioned and reversible where practical; deletion and backup behavior are documented; outbound data flows are testable; adapter failure must not destroy local content. No stack, encryption guarantee, cloud infrastructure or working runtime is asserted.
