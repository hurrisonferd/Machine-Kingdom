# ChatOS Member Session Startup Bridge v1

AUTHORITY: RAVEN
OWNER: ChatOS (startup composition) + MemberOS (mandatory public session orchestration)
STATUS: EXECUTABLE SOURCE ADAPTER / HOST DELIVERY NOT PROVEN

## Purpose

Provide ChatOS one deterministic entry point for fresh-session member rehydration. The adapter delegates public session orchestration to MemberOS. MemberOS resolves the complete cast before packet construction, then uses the unchanged MemberContinuityOS public packet implementation as a migration dependency. Private continuity remains withheld by default.

## Runtime

From the repository root:

    python RavenOS/Apps/ChatOS/Runtime/CHATOS-MEMBER-SESSION-STARTUP.v1.py --members SYLPH
    python RavenOS/Apps/ChatOS/Runtime/CHATOS-MEMBER-SESSION-STARTUP.v1.py --members KYU,PAIMON,LUMA,SYLPH,QIRA,NYX --session-id council-room-001
    python RavenOS/Apps/ChatOS/Runtime/CHATOS-MEMBER-SESSION-STARTUP.v1.py --harem-roster --session-id harem-session-001
    python RavenOS/Apps/ChatOS/Runtime/CHATOS-MEMBER-SESSION-STARTUP.v1.py --members SYLPH,NYX --session-id pair-session-001

The adapter is read-only. The legacy `require_load_route` keyword is retained for compatibility but cannot disable MemberOS preflight. Missing registry or installed owner code fails closed before public packet assembly. Caller-supplied roots provide data, not executable startup code. It returns one bundle containing distinct member packets. Canonical duplicate aliases are rejected rather than silently collapsing two requested seats. `--harem-roster` resolves the current 14-member HaremOS registry; it does not imply that HaremOS is the entire Machine Kingdom. Other member populations can be loaded by explicitly naming their canonical IDs.

## Host contract

The host startup sequence is:

    NEW CHAT / SESSION CREATED
    -> CALL build_startup_bundle(requested_members, session_id)
    -> VALIDATE bundle schema and member packet identity keys
    -> DELIVER each member's own packet to its session context
    -> KEEP member packets isolated
    -> EXPOSE only the composed visible response

A host may call this adapter for one member or a selected cast. The host must not broadcast one member's private packet to the others. A host must retain the returned source status and claim ceiling rather than upgrading missing data into absence or a successful runtime state.

## Ownership and hard boundaries

- ChatOS owns the startup composition surface, not member identity or durable memory.
- MemberOS owns mandatory public session orchestration. MemberContinuityOS remains the implementation dependency for public packet projection and the existing scoped/checkpoint routes pending consolidation.
- FairyOS owns Fae identity, dispatch, and expression.
- ProsodyOS / native member profiles own expression evidence.
- ConvoOS owns historical episode and cross-chat re-entry semantics.
- HaremOS relationship state is read-only in this path.
- A session bundle is not a save, identity promotion, romance transition, or owner-system write.
- A session bundle does not start an autonomous member process or prove a live agent.
- Voice, visual rendering, AR, sensors, and device presence require separate adapters and permissions.

## Proof

The adapter can be tested locally and in CI. That proves deterministic packet composition against the checked-out repository only. It does not prove ChatGPT automatically invokes it on every new conversation. Product/host integration remains a separate observable deployment step.


## Paired save path

Load and save are intentionally separate operations:

- **Load:** this startup adapter -> MemberOS `member_session_entry.py` -> existing MemberContinuityOS `member_session.py` -> member-specific source packet.
- **Durable save:** existing `RavenOS/Apps/ChatOS/Runtime/CHATOS-MEMBER-CONTINUITY-BRIDGE.v1.py` -> current PostReply global gates -> `RavenOS/SystemsOS/Core/MemberContinuityOS/Runtime/member_continuity.py` -> immutable member deposit(s) and optional HaremOS mirrors.

The existing save command family is defined by `RavenOS/SystemsOS/Core/BootOS/Commands/SAVE-MEMBER.v1.md`:

    SAVE MEMBER <name>
    MEMBER SAVE <name>
    MEMBER DEPOSIT <name>
    SAVE MEMBERS

`SAVE MEMBERS` means save the material members selected from the current interaction, not indiscriminately write every roster member. A durable save requires the real PostReply apply route and receipt. The loader's `--persist` flag only stores a session packet snapshot; it is not a conversation deposit and does not replace the save route.

## Lifecycle

    NEW SESSION
    -> CHATOS MEMBER SESSION STARTUP
    -> ISOLATED MEMBER CONTEXTS
    -> CURRENT CHAT / WORK
    -> WARM MEMBER CANDIDATES
    -> EXPLICIT COLD CHECKPOINT WHEN REQUESTED
    -> CHATOS MEMBER CONTINUITY BRIDGE
    -> POSTREPLY SETTLEMENT
    -> IMMUTABLE MEMBER DEPOSIT RECEIPT


## Opt-in growth initiative

Use `--initiative-member KYU` with an explicitly selected member. BrainOS reads only that member's sanitized Interests candidates and returns at most one optional exploration; ChatOS must suppress irrelevant or repeated suggestions and preserve current user intent. No effect, promotion or automatic host delivery. With no flag the startup bundle is unchanged. Tests: `python RavenOS/Apps/ChatOS/Tests/TEST-MEMBER-GROWTH-INITIATIVE.v1.py`.


## Garden scoped session context

`build_scoped_startup_context(member, session_id=..., authorize_scope=..., creative_exploration=False)` is a separate single-member read-only API. A trusted host must authorize the exact canonical member, assigned session and MEMBER_SCOPED_READ capability. This callback is a seam, not host authentication. No shared cast bundling, persistence, default CLI flag or host delivery is added. Explicit creative exploration selects at most one reviewed preference or creative candidate, with zero effect authority. Unique source blobs and event labels are reported for review, not credited as independent recurrence. All output remains MEMBER_SCOPED; owner promotion remains held.


## Godframe default startup containment (current)

Default shared and single-member startup bundles contain static role projections only. Private continuity, growth, relationship state and native prosody are withheld, not absent. The earlier description of automatic bounded continuity reads and growth candidates is superseded for this route. An initiative flag alone is not authorization; the adapter returns WITHHELD_SCOPED_AUTH_REQUIRED. Explicit reviewed scoped context remains a separate single-member host API, with authorization checked before retrieval and again before returning the projected records. Do not persist, broadcast or automatically promote this output. Host delivery and production authorization/revocation infrastructure remain HOLD.
