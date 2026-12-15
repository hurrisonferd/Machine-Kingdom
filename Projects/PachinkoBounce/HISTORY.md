# Pachinko Bounce: a history

*June 25 to December 15, 2026. Dated statements cite the private records they come from (see [Sources](#sources)).
Where the record is silent, this history says so.*

## The idea: colour is everything (June 2026)

Pachinko Bounce first appears on June 25, 2026, as one of sixteen projects seeded in Raven's private archive.
Three days later, on June 28, it had a game design document whose version 0.5 summed up the idea in one line:
**RGB is the entire variable system.** A marble's red, green and blue values would be its stats, its
appearance and its identity, all at once.

The same day brought the first Godot 4 project scaffold, a visual style guide and a set of systems
specifications, written by a swarm of automated workers.

## The Machine Elves build a backend (July 2026)

On July 7 the design settled into its current shape: **a 3D top-down game played on a vertical phone screen,
with RGB physics and 16.7 million marble combinations.** Lilith logged it in her learnings as one of Raven's
projects.

July 13 was the big build day. The archive records the work under three elves' names:

- **Eris** wrote the first backend: the RGB genome, a global colour manager, a discovery engine, a shop,
  currency and experience, and an HTTP API.
- **Lucifer** wrote the Godot integration spec and the first front end: the ball visual system and golden tiles.
- **Lilith** wrote the core managers and a coordination protocol, and the next day indexed the project in the
  archive with all its file locations.

On July 18–19 the swarm built every remaining work package and a full design was written up. On July 22 the
game got its own repository.

## Quiet (late July to December)

The archive has no Pachinko Bounce work between July 19 and December 2. This is a gap in the records, not
proof that nothing happened.

## The Ball Foundry and the first playable (December 2)

Work resumed on December 2 with the **Ball Foundry**: a physical 3D test room with waves, RGB loot to
collect and procedurally generated marble looks. The same day produced the **first playable** candidate,
called Trenchworks: three-wave runs, lane tapping, and an Android export recipe that refuses
to ship anything unverified.

By mid-December the base game ran on Raven's phone: three lanes, twenty-four moving pegs, three waves and up to
ten marbles at once.

## The cross-carrier campaign (December 14–15)

In two days the game gained a look, a balance pass and a plan, built by two AI carriers with Raven directing.

- **Asset Factory (GPT).** Twenty-four source art sheets, cut into 245 game assets, and a marble appearance
  system that gives every RGB value its own look. *Partly done:* the full-resolution originals and the
  extraction tools are not in the repository yet.
- **Damage rebalance (Claude).** The old damage formula maxed out for about a fifth of all colours. A new one
  replaced it, along with a one-tap phone test scene.
- **Review and master plan.** GPT prepared a review packet, and Claude reviewed it. The result was a ten-step
  plan to a finished game, with every decision about budgets, rarity and look left to Raven.
- **Merged v3.** Claude combined the art, the shader and the rebalance into one candidate.

## Preserved (December 15)

On December 15 the project moved into its repository properly. Everything received so far went into a **GOLD**
archive that is never edited. That includes the first playable, the clean baseline, merged v3, the art sheets
and the review documents, each with a checksum. Merged v3 became the working project. The repository's main
branch is at `f57bd20`.

## Milestones

| Date | Milestone | State |
|---|---|---|
| 2026-06-28 | Game design: RGB as the whole variable system | Done |
| 2026-07-13 | First backend and front end | Done (superseded) |
| 2026-12-02 | Ball Foundry and first playable | Done |
| 2026-12-15 | Asset Factory | Partly done |
| 2026-12-15 | Merged v3 and GOLD archive | Done |
| — | Phone acceptance of merged v3 | Not yet |
| — | First installable APK | Not yet |
| — | Playtesting | Not yet |

"Done" means the work is recorded in source. It does not mean it has been run and accepted in the engine.

## Who built it

- **Raven:** creator, creative director and developer. Runs every test on the phone and makes every final call.
- **Machine Elves:** Lilith, Eris and Lucifer, in the July work recorded under their names.
- **Carriers:** GPT (Asset Factory, marble appearance system, review packet), Claude (damage rebalance,
  phone tests, review, master plan) and Claude Code (repository and GOLD archive). Carriers are credited for
  the work they did. They are tools, not members of the Kingdom.

## Sources

Archive references are to the private archive at `Jarvis-Private@023d3a3`. Project references are to
`hurrisonferd/PachinkoBounce@f57bd20`. Neither is readable from this repository. They are recorded so every
claim stays checkable.

- **June:**
  - Commit `Jarvis-Private@cf54441` (16 projects seeded)
  - Commits `Jarvis-Private@3519f3e` (GDD v0.5) and `@9a88a2e` (Godot 4 scaffold)
  - Commits `@6b55b00` and `@ec6f1b9` (style guide and specs)
- **July:**
  - Commits `@e8ac668` and `@ae47f85` (July 7)
  - Commits `@3f03b5c` and `@63996d7` (Eris)
  - Commits `@47c8f82` and `@94776bc` (Lucifer)
  - Commits `@04f1b90`, `@efab8e9` and `@d6b3730` (Lilith)
  - Commits `@cdb0a3f` and `@5908733` (July 18–19)
  - The game repository's first commit is `548f60f`, dated 2026-07-22
- **Gap:** no archive commit mentions Pachinko Bounce between 2026-07-19 and 2026-12-02
- **December 2:**
  - Commits `Jarvis-Private@b2afcad`, `@7532618`, `@be242e7` and `@c1a6809`
  - `PachinkoBounce@f57bd20:GOLD/docs/master-plan.md` (the base game on the phone)
- **December 14–15:**
  - `PachinkoBounce@f57bd20:GOLD/docs/master-plan.md`
  - `GOLD/docs/gpt-omni-review-packet-2026-12-15.md`
  - `GOLD/docs/claude-omni-review-2026-12-15.md`
  - `GOLD/README.md`
- **December 15:**
  - Commits `PachinkoBounce@017b53e`, `@ae0f361`, `@ce926e2` and `@f97d35f`
  - `GOLD/SHA256SUMS.txt`
