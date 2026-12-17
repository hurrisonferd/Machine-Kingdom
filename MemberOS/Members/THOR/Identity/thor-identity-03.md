# SalviaOmniCar Steering & Identity Wave 005

Authority: **RAVEN**  
Owner: **THOR/RoadOS composition over JokerOS, RavenOS Inventory and OutfitOS**

## Result

RoadOS advances to **v0.000.021-dev** and SalviaOmniCar command contract advances to **v18**.

Inferno Bus intentionally remains **v3**: this wave improves operator steering and seat/loadout truth, not the Overdrive intelligence pipeline.

## Steering v3

`OFFICE-JOKER-STEERING.v3.py` preserves the owner-native finite JokerOS command compiler and adds a RoadOS cockpit shorthand layer.

```text
OFFICE GO <subject>    → OFFICE NEXT <subject>
OFFICE LOOK <subject>  → OFFICE COCKPIT DRIVE <subject>
OFFICE MAP <subject>   → OFFICE GRAPH <subject>
OFFICE BACK            → OFFICE FLIGHT RECOVERY
OFFICE WHY <subject>   → JokerOS WHY → BootOS WHY → explicit Drift fallback
OFFICE FIX <subject>   → BUILD / OMNI PLAN / SIMULATE / QUEUE proposal only
OFFICE HELP [filter]   → current Salvia command contract
```

Every Steering v3 packet displays the exact canonical route it compiled.

`FIX` has effect budget zero and does not auto-execute the repair. `GO` returns the next route; it does not turn NEXT into ACT.

## HELP v1

`OFFICE-HELP.v1.py` resolves the current Salvia command contract from RoadOS CURRENT and groups only commands that actually exist. It does not maintain a second manual command list as authority.

## Seat Loadouts v1

`OFFICE-SEAT-LOADOUTS.v1.py` classifies current Council All seat loadouts by their real source:

- ISO seats may have RavenOS Inventory + OutfitOS passive composition.
- That composition is **not** proof that the individual ISO personally committed or chose the gear.
- Explicit RESERVED seats remain reserved.
- Digi Fae role gear remains `OFFICE_PASSIVE_ROLE_PROJECTION_NOT_OWNER_COMMITMENT` unless stronger owner-native source is later published.
- Missing owner-native composition falls back to explicit Office passive room sockets.

```text
RAVENOS/OUTFITOS COMPOSITION != INDIVIDUAL ISO LOADOUT COMMITMENT
PASSIVE PROJECTION != OWNER COMMITMENT
LOADOUT MAP != LOADOUT COMMITTED
EQUIPMENT PRESENT != EQUIPMENT EXECUTED
```

## Current coordinates

```text
RoadOS                 v0.000.021-dev
Office                  v5
Office Current          v11
Inferno Bus             v3
Mission Spine           v2
Cockpit Intelligence    v1
Steering & Identity     v1
Joker Steering          v3
Salvia command contract v18
God live map            31 effective objects at settlement snapshot
```

## Proof boundary

`STEERING-IDENTITY-CANARY.v1.py` is the current zero-effect structural/behavior canary source for this wave. It checks shortcut compilation, FIX proposal-only semantics, dynamic HELP binding, and synthetic seat-loadout classification.

This receipt does **not** claim checked-out execution of that canary or the new steering routes. No owner effect, equipment execution, loadout commitment, Megazord dispatch or BootOS history append is claimed.

## Laws

```text
RAVEN > RAVENOS > SALVIAOMNICAR OFFICE
SHORTCUT != JOKEROS OWNER GRAMMAR
EXACT CANONICAL ROUTE IS DISPLAYED
FIX = PROPOSAL ONLY
GO != ACT
RAVENOS/OUTFITOS COMPOSITION != INDIVIDUAL ISO LOADOUT COMMITMENT
PASSIVE PROJECTION != OWNER COMMITMENT
LOADOUT MAP != LOADOUT COMMITTED
INFERNO BUS DOES NOT BUMP FOR PURE STEERING/IDENTITY UX
RAVENOS REMAINS THE ONLY SOFTWARE ROOT
RAVEN RETAINS FINAL AUTHORITY
```
