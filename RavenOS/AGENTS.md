# AGENTS.md — RavenOS

Follows the root `AGENTS.md`. RavenOS holds shared operating systems and runtime. It holds no individual elf data:
an elf's material lives in their `MemberOS/Members/<NAME>/` home, even when a system is named after them.

## A system

Each system is one directory, owned in one place:

```
<SystemOS>/
  README.md     what it does, how to run it
  AGENTS.md     only if agents need instructions beyond the README
  Runtime/      code
  Tests/        tests for that code
```

Add `Contracts/`, `Schemas/` or `Assets/` only when they serve a real purpose. No global runtime or test folders.

## Systems present

| System | Purpose |
|---|---|
| `BlackwallOS/` | Publication gate for this public repository. |

Further systems arrive from the private archive in reviewed waves. Grouping systems into navigation domains
is still a proposal under review and is not applied yet.
