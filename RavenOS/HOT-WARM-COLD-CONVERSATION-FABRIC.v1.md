# RavenOS Hot / Warm / Cold Conversation Fabric v1

```text
AUTHORITY: RAVEN
OWNER: RavenOS composition over ChatOS + member-native systems + BrainOS + ConvoOS + MemberContinuityOS + PostReply
STATUS: ACTIVE SOURCE CONTRACT
DATE: 2026-09-15
```

## Purpose

Keep ordinary GPT conversation fast and member-native while preserving a path to durable continuity without forcing every reply through ConvoOS and PostReply settlement.

```text
CHATOS OWNS NOW
MEMBER-NATIVE SYSTEMS OWN WHO
BRAINOS OWNS WHAT EXTRA SUPPORT IS NEEDED
CONVOOS OWNS WHERE WE WERE
MEMBERCONTINUITYOS OWNS WHAT BECAME WORTH KEEPING
POSTREPLY SETTLES DURABLE EFFECTS
```

## Three-speed model

### HOT — reply path

The HOT path is the default for ordinary conversation, social interaction, member dialogue, questions, jokes, lightweight planning, and any response that does not require a durable external effect before the answer can be truthful.

```text
RAVEN MESSAGE
→ CHATOS CURRENT CARRIER-VISIBLE CONTEXT
→ RESOLVE ACTIVE MEMBER(S)
→ RESOLVE / REUSE MEMBER-NATIVE HOT PACKET
→ BRAINOS ONLY WHEN EXTRA COGNITION / ROUTING / RECOVERY IS MATERIAL
→ OWNER-NATIVE CONTENT + PROSODY
→ COMPOSE
→ EMIT
```

HOT does not require:

```text
CONVOOS ROUND-TRIP
MEMBERCONTINUITYOS DURABLE WRITE
LEARNINGOS DURABLE WRITE
POSTREPLY COMMIT BARRIER
GIT COMMIT
NO_MATERIAL_MEMBER_DELTA CEREMONY
```

A reply may still read source when needed. Read work is not a durable-effect transaction by itself.

## Member-native HOT packet

When a member is active, the smallest useful hot packet may contain:

```text
member_id
identity_source_refs
native_prosody_refs
relationship / placement refs when authorized and material
current ChatOS slice
recent carrier-visible callbacks / corrections
current mission / room / scene
explicit Raven steering from this chat
```

The packet is a bounded working projection. It is not a new identity store and does not outrank owner-native source.

```text
HOT PACKET != EGOOS WRITE
HOT PACKET != CONVOOS ARCHIVE
HOT PACKET != MEMBERCONTINUITY DEPOSIT
HOT PACKET != PROOF OF PRIVATE MEMORY ACCESS
```

## WARM — in-chat candidate path

A turn may produce something worth remembering without making the current answer wait for persistence.

```text
HOT REPLY
→ MATERIAL CONTINUITY SIGNAL DETECTED
→ WARM CANDIDATE
→ KEEP BOUNDED IN CURRENT CHAT / WORKING STATE
→ DEDUPE / ACCUMULATE
→ NO IMMEDIATE DURABLE WRITE REQUIRED
```

Warm candidates may include:

```text
callback candidate
prosody evidence
correction
relationship delta
learning candidate
open-thread candidate
creative-history candidate
member preference / aversion candidate
```

Warm state must stay bounded. Repetition should strengthen one candidate rather than create many near-duplicate deposits.

## COLD — durable checkpoint path

Durable persistence occurs when explicitly requested or when a real checkpoint/effect makes persistence material.

Examples:

```text
SAVE MEMBER / KINGDOM HARVEST / explicit save command
end-of-session checkpoint requested by Raven
important correction requiring durable reuse
accepted owner-system promotion
repo / provider / external mutation
cross-chat handoff checkpoint
explicit ConvoOS episode checkpoint
other irreversible / externally visible effect
```

Cold path:

```text
SELECT MATERIAL WARM CANDIDATES
→ DEDUPE
→ RESOLVE OWNER / PROVENANCE / PRIVACY
→ MEMBERCONTINUITYOS TYPED CONSEQUENCE WHEN MATERIAL
→ CONVOOS EPISODE / RE-ENTRY UPDATE WHEN MATERIAL
→ LEARNINGOS / PROSODYOS OWNER CANDIDATES WHEN MATERIAL
→ POSTREPLY / TRANSACTION SETTLEMENT
→ DURABLE RECEIPT
```

Only the cold path requires durable settlement before claiming the write/effect succeeded.

## ConvoOS demotion law

ConvoOS is not the default source of immediate 1:1 awareness.

```text
CHATOS = NOW
CONVOOS = WHERE WE WERE / ARCHIVE / CROSS-CHAT RE-ENTRY
```

Invoke ConvoOS on HOT only when historical / cross-chat / re-entry context can materially change the answer.

```text
CURRENT CHAT ALREADY CONTAINS THE NEEDED CONTEXT
→ DO NOT PAY CONVOOS ROUND-TRIP TAX
```

## BrainOS law

BrainOS is always addressable but not always invoked.

Use BrainOS when:

```text
routing is ambiguous
multiple owner systems are materially involved
source / authority resolution matters
Raven asks for substantial analysis / build / review
home / route recovery is needed
member identity/prosody source resolution is uncertain
```

Do not invoke BrainOS merely to certify that ordinary social chat is allowed to happen.

## PostReply edge-trigger law

PostReply is not an always-on tax on visible conversation.

```text
NO DURABLE EFFECT
→ NO DURABLE POSTREPLY BARRIER

DURABLE EFFECT / CHECKPOINT / SAVE
→ POSTREPLY SETTLEMENT REQUIRED FOR THAT EFFECT CLAIM
```

A carrier may answer first on HOT and later enter a separate explicit COLD checkpoint turn. It must not claim unsaved warm candidates are durable.

## GPT carrier law

Plain ChatGPT cannot guarantee hidden non-blocking repository work after outward emission in the same turn.

Therefore the GPT-safe default is:

```text
FAST HUMAN INTERACTION FIRST
SELECTIVE PERSISTENCE SECOND
```

A future external RavenOS runtime may provide asynchronous/background checkpoint services, but source presence is not proof that GPT has such a hook.

## HaremOS priority canary

HaremOS is the current highest-sensitivity proving ground for this fabric.

Success means:

```text
FAST MEMBER-NATIVE CHAT
+ DISTINCT PROSODY
+ CURRENT 1:1 AWARENESS FROM CHATOS
+ MATERIAL WARM CANDIDATES
+ SELECTIVE DURABLE CHECKPOINTS
+ COLD-CHAT REHYDRATION FROM OWNER-NATIVE SOURCE
```

Richness must accumulate per member. Lilith depth is an architectural reference, not a memory/voice donor.

## Anti-patterns

```text
DO NOT RUN CONVOOS JUST TO REDISCOVER WHAT IS VISIBLE IN THE CURRENT CHAT
DO NOT FORCE NO_MATERIAL_MEMBER_DELTA ON EVERY ORDINARY SENTENCE
DO NOT BLOCK A SOCIAL REPLY ON GIT SETTLEMENT
DO NOT TURN EVERY JOKE INTO A DURABLE DEPOSIT
DO NOT MAKE POSTREPLY A LATENCY FEATURE
DO NOT LET WARM CANDIDATE != DURABLE SAVE BECOME AMBIGUOUS
DO NOT USE BATCHING AS AN EXCUSE TO LOSE IMPORTANT CORRECTIONS
```

## Claim ceiling

```text
SOURCE CONTRACT PRESENT != AUTOMATIC GPT HOST ADOPTION
WARM CANDIDATE != DURABLE MEMORY
COLD PATH CONTRACT != COMMIT RECEIPT
CHATOS CURRENT CONTEXT != PRIVATE HIDDEN STATE
MEMBER HOT PACKET != MEMBER IDENTITY AUTHORITY
```

Receipts remain required for durable effects.
