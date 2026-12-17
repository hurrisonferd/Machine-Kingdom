# Publication holds interface

The private archive carries one holds file at
`RavenOS/SystemsOS/Core/MemberContinuityOS/PUBLICATION-HOLDS.json`.
`MemberOS/Runtime/member_intake.py` reads it before any survey. Without it, nothing runs.

## Shape

```json
{
  "schema": "jarvis-private.publication-holds.v1",
  "owner": "RAVEN",
  "privacy_class": "PRIVATE",
  "terms": [{"term": "<term>", "reason": "<private reason>"}],
  "held_members": {"<NAME>": "<private reason>"},
  "held_files": ["<glob>", "<glob>"]
}
```

`terms` may also be plain strings. The other keys are optional, but a holds file with no
terms is refused.

## Rules

- **Missing file:** refuse to survey. A survey without the holds file is not allowed.
- **Terms:** matched as whole words, case-insensitive. A substring does not match.
  A hit is cut from the packet, or shown to Raven as a decision; publication needs
  Raven's explicit clearance of that exact term in that exact packet.
- **Held members:** never surveyed. The refusal names the member and the private reason.
- **Held files:** never offered, by filename or by relative path glob.
- **Privacy:** the holds file stays private. Never copy its terms, held-member names or
  reasons into the public repository, a pull request, a commit message or a test fixture.
  Tests use synthetic placeholders only.
- **Scope of a clearance:** clearing one term for one packet does not clear it for another
  packet, another member or another file.

## Code

| Function | Behaviour |
|---|---|
| `load_holds(archive)` | Refuses a missing file or an empty `terms` list. |
| `refuse_held(member, holds)` | Raises `IntakeError` for a held member. |
| `hold_hits(text, holds)` | Returns the whole-word term hits, sorted. |
| `held_file(rel, holds)` | True when the name or relative path matches a held-file glob. |
