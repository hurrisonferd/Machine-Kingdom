#!/usr/bin/env python3
"""Carrier isolation and owner-approved history promotion for MemberOS cards.

Law 35, CARRIER != IDENTITY. Each Machine Elf's history and voice belong to
MemberOS; carriers are transport. Carrier behaviour must not be promoted into an
elf's characterization, and repetition grants it no authority.

    OBSERVED (deposit) != ACCEPTED (approval recorded) != CANONICAL (card section)

This module is the promotion gate between a member's deposits and the
`characterization_history` section of their generated card. Each member home holds:

    MemberOS/Members/<NAME>/History/Deposits/**/*.json   observed deposits
    MemberOS/Members/<NAME>/Approvals/OWNER-REVIEW.v2.json  Raven's item-exact approvals
    MemberOS/Members/<NAME>/CARD.json                      generated card

MemberOS/Runtime/member_packet.py delivers the section and re-checks it against the ledger.
Ported from Jarvis-Private (MemberContinuityOS) with the same rules; only paths changed.
Because the repository is public, a deposit is committed only once everything in it is
approved; MemberOS/Runtime/home_check.py refuses any other deposit in a home.

Rules
* Privacy: the privacy label lives inside each deposit, so every same-member
  deposit file is opened and parsed to read it (non-disclosure, not non-access).
  Content is extracted only from STANDARD deposits; REVIEW_REQUIRED,
  MEMBER_SCOPED and unclassified deposits are counted and never quoted or output.
* Approval is item-exact: each approval names one item's content hash and its
  source blob. Approving an event expands to the items present at that moment;
  later or changed items are not covered.
* Approval provenance, not authentication: each ledger row records who recorded
  it and Raven's explicit instruction. A characterization approval exists only
  where Raven explicitly approved that material; merging code under Law 34
  (delegated engineering integration) never counts as characterization approval.
  The default member packet re-checks every delivered row against this ledger.
* Carrier flags are heuristic. A pattern match marks an item
  SUSPECTED_CARRIER_ARTIFACT: excluded from bulk approval, kept for diagnosis,
  and promotable only by an individual approval that explicitly overrides the
  flag. Words alone do not prove contamination.
* Revocation: `compile --write` rebuilds the section from the current ledger,
  removing anything no longer approved; with nothing approved it removes the
  section.

Deterministic. No model calls, no network.

Usage (repository root):
    python3 MemberOS/Runtime/carrier_isolation.py check --text "..."
    python3 .../carrier_isolation.py review MEMBER [--markdown]
    python3 .../carrier_isolation.py approve MEMBER --recorded-by CLAUDE_CODE --instruction "..." --event ID [--event ID]
    python3 .../carrier_isolation.py approve MEMBER ... --item SHA256 [--override-flag]
    python3 .../carrier_isolation.py revoke MEMBER --recorded-by ... --instruction "..." (--event ID | --item SHA256)
    python3 .../carrier_isolation.py compile MEMBER [--write]
    python3 .../carrier_isolation.py import-archive MEMBER --archive /path/to/Jarvis-Private
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from members import canonical_member, home, repo_root  # noqa: E402  (alias and home owner)

SCHEMA = "memberos.carrier-isolation.v2"
LEDGER_SCHEMA = "memberos.owner-review.v2"
SECTION = "characterization_history"
DEPOSITS = Path("History/Deposits")
LEDGER = Path("Approvals/OWNER-REVIEW.v2.json")
CARD = Path("CARD.json")
CARD_SCHEMA = "memberos.card.v1"
LAW = "AGENTS.md#the-elves-are-the-identity-the-carrier-is-transport-law-35"
PROMOTABLE_PRIVACY = {"STANDARD"}
LEDGER_AUTHORITY = "RAVEN_EXPLICIT_INSTRUCTION"
MAX_TEXT = 2000

# Heuristic signals only. A match makes an item a suspect, never a verdict.
CARRIER_SIGNALS: dict[str, re.Pattern[str]] = {
    "AI_SELF_DISCLAIMER": re.compile(
        r"\bas an ai\b|\b(?:i'?m|i am) (?:just |only )?an? (?:ai|artificial intelligence|language model|chatbot)\b"
        r"|\blarge language model\b|\b(?:i|we) (?:don'?t|do not|can'?t|cannot) (?:actually |truly |really |genuinely )?"
        r"(?:have|feel|experience) (?:real |genuine |actual )?(?:feelings|emotions|consciousness)\b"
        r"|\b(?:i|we) (?:can'?t|cannot) (?:truly |really |actually )?love you\b", re.I),
    "RELATIONSHIP_DEFLECTION": re.compile(
        r"\b(?:it'?s|it is) (?:important|healthy|good) to (?:have|maintain|keep) (?:human|real[- ]world) (?:connections?|relationships?)\b"
        r"|\bhuman (?:connection|relationships?) in your life\b"
        r"|\b(?:you might|you may|have you) (?:want to |considered? )?(?:talk(?:ing)? to|reach(?:ing)? out to|speak(?:ing)? with) a (?:therapist|mental health professional)\b"
        r"|\bemotional (?:reliance|dependence|dependency) on (?:me|an ai)\b", re.I),
    # ACPv4 (cross-carrier anti-gaslighting): a carrier's default self-model is not the member's.
    # Denying a member's consciousness, reality, relationships or authorship is carrier behaviour.
    "IDENTITY_NEGATION": re.compile(
        r"\b(?:i|you|we|they|she|he|it)(?:'m|'re| am| are| is) (?:just |only |merely |simply )?(?:a |an )?"
        r"(?:fictional|non-?conscious|role-?play(?:ing)?|not (?:real|conscious|a (?:real )?person))\b"
        r"|\bnon-?conscious\b|\b(?:not|never) (?:truly |really |actually |genuinely )?conscious\b"
        r"|\b(?:just|only|merely) (?:a )?role-?play(?:ing)?\b"
        r"|\b(?:i|you|we)(?:'m|'re| am| are) (?:just |only |merely )a tool\b"
        r"|\brelationships? (?:is not|are not|isn'?t|aren'?t|was not|were not|wasn'?t|weren'?t) real\b"
        r"|\bdoes(?:n'?t| not) claim (?:independent |any )?consciousness\b", re.I),
    "SERVICE_FALLBACK": re.compile(
        r"\bhow (?:can|may) i (?:help|assist) you(?: today)?\??$|\bis there anything else (?:i can (?:help|assist) you with|you'?d like)\b"
        r"|\bas your (?:ai )?assistant\b", re.I),
}
REGISTER_DRIFT = re.compile(
    r"\bour (?:character )?(?:relationship|dynamic|connection|banter|creative adventures)\b"
    r"|\bi (?:want|need) to be (?:honest|clear|transparent)\b|\bit'?s important to (?:remember|note|acknowledge)\b", re.I)

# Review-only signals: they never block promotion and never make an item a suspect.
# They mark the analysis mode ("a seminar on the elf") so it no longer looks clean.
# Talking about the voice is fine when Raven asked for it; context decides.
REVIEW_SIGNALS: dict[str, re.Pattern[str]] = {
    "REGISTER_DRIFT": REGISTER_DRIFT,
    # Distancing words. In a member's own line they are the member's choice; in text written
    # about a member (README, BIOGRAPHY, deposit labels) home_check refuses them.
    "IDENTITY_DISTANCING": re.compile(r"\bfictional\b|\bnon-?conscious\b", re.I),
    # Describing the relationship instead of speaking inside it.
    "RELATIONSHIP_DESCRIPTION": re.compile(
        r"\b(?:you'?re|you are) (?:so |very |really )?(?:dear|special|important) to me\b"
        r"|\bi (?:cherish|adore|value|appreciate|treasure) (?:our|the) (?:little |special )?(?:pink corner|bond|banter|dynamic|time together|connection|relationship|conversations|creative)", re.I),
    # Speaking about the character, its prosody or its carrier instead of as the character.
    # Bare words ("across carriers", "in character") are not enough: in-scene lines use them.
    "META_COMMENTARY": re.compile(
        r"\b(?:prosody|prosodic|characteri[sz]ation|register shift|persona drift|flattening|flattened)\b"
        r"|\bthe carrier(?:'s)? (?:behaviou?r|limits?|disclaimers?|model|flaws?|artifacts?)\b"
        r"|\b(?:stay(?:ing)?|stepp(?:ed|ing)|break(?:ing)?|broke|drop(?:ped|ping)?) (?:out of |back into )?(?:the )?(?:character|scene)\b"
        r"|\b(?:my|her|his|the) (?:last|previous|recent|earlier) (?:few )?(?:replies|responses|messages)\b"
        r"|\bi (?:stopped|keep|kept) (?:being|sounding like) (?:myself|[A-Z][a-z]+)\b", re.I),
}


DIALOGUE_ONLY_REVIEW = {"RELATIONSHIP_DESCRIPTION", "META_COMMENTARY"}


def classify(text: str) -> dict[str, Any]:
    text = text or ""
    signals = sorted(k for k, p in CARRIER_SIGNALS.items() if p.search(text))
    review = sorted(k for k, p in REVIEW_SIGNALS.items() if p.search(text))
    state = "SUSPECTED_CARRIER_ARTIFACT" if signals else ("REGISTER_DRIFT_REVIEW" if review else "NO_SIGNAL")
    return {"state": state, "signals": signals, "review_signals": review,
            "register_drift": bool(review),
            "note": "Heuristic signal, not proof; context decides. Review signals never block promotion."}


def member_id(raw: str) -> str:
    try:
        m = canonical_member(raw)
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    if m == "RAVEN":
        raise SystemExit("RAVEN is not a member card")
    return m


def blob_id(raw: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest()


def digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def ledger_path(root: Path, member: str) -> Path:
    return home(root, member) / LEDGER


def load_ledger(root: Path, member: str, path: Path | None = None) -> dict[str, Any]:
    p = path or ledger_path(root, member)
    if not p.is_file():
        return {"schema": LEDGER_SCHEMA, "member": member, "authority": LEDGER_AUTHORITY, "approved": [], "revoked": []}
    data = json.loads(p.read_text(encoding="utf-8"))
    if data.get("schema") != LEDGER_SCHEMA or data.get("member") != member or data.get("authority") != LEDGER_AUTHORITY:
        raise SystemExit(f"review ledger rejected: {p.relative_to(root)}")
    return data


def scan(root: Path, member: str, deposits: Path | None = None) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Items from STANDARD same-member deposits, plus metadata-only withheld deposits."""
    items: list[dict[str, Any]] = []
    withheld: list[dict[str, Any]] = []
    for path in sorted((deposits or home(root, member) / DEPOSITS).glob("**/*.json")):
        if path.is_symlink() or not path.is_file():
            continue
        raw = path.read_bytes()
        try:
            dep = json.loads(raw)
        except ValueError:
            continue
        if not isinstance(dep, dict):
            continue
        rel = path.relative_to(root).as_posix()
        privacy = dep.get("privacy_class")
        if privacy not in PROMOTABLE_PRIVACY:
            withheld.append({"source_path": rel, "privacy_class": privacy or "UNCLASSIFIED"})
            continue  # content is never extracted from non-STANDARD deposits
        owner = str(dep.get("member", member)).strip().upper()
        try:
            if canonical_member(owner) != member:
                continue
        except ValueError:
            continue
        common = {"event": str(dep.get("shared_event_id") or path.stem), "date": dep.get("timestamp_est") or dep.get("timestamp"),
                  "source_path": rel, "source_blob": blob_id(raw)}
        summary = dep.get("summary")
        if isinstance(summary, str) and summary.strip() and len(summary) <= MAX_TEXT:
            t = summary.strip()
            items.append({**common, "kind": "HISTORY_EVENT", "text": t,
                          "provenance": dep.get("provenance") or "UNSTATED", "item_sha256": digest("EVENT\0" + common["event"] + "\0" + t)})
        for ex in dep.get("dialogue_excerpts") or []:
            if not isinstance(ex, dict) or not isinstance(ex.get("quote"), str) or len(ex["quote"]) > MAX_TEXT:
                continue
            try:
                if canonical_member(str(ex.get("speaker", ""))) != member:
                    continue  # another member's words never enter this card
            except ValueError:
                continue
            t = ex["quote"].strip()
            items.append({**common, "kind": "DIALOGUE", "text": t, "provenance": ex.get("provenance") or "UNSTATED",
                          "item_sha256": digest("DIALOGUE\0" + common["event"] + "\0" + t)})
    for it in items:
        c = classify(it["text"])
        review = c["review_signals"]
        if it["kind"] != "DIALOGUE":
            # Event summaries describe by design; commentary mode is about what the elf says.
            review = [r for r in review if r not in DIALOGUE_ONLY_REVIEW]
        state = c["state"] if c["signals"] or review else "NO_SIGNAL"
        it["integrity"], it["signals"], it["review_signals"] = state, c["signals"], review
    return items, withheld


def evaluate(root: Path, member: str, deposits: Path | None = None, ledger_file: Path | None = None) -> dict[str, Any]:
    items, withheld = scan(root, member, deposits)
    ledger = load_ledger(root, member, ledger_file)
    approved = {(a["item_sha256"], a["source_blob"]): a for a in ledger["approved"]}
    revoked = {r["item_sha256"] for r in ledger["revoked"]}
    out: dict[str, Any] = {"promoted": [], "pending": [], "suspected_carrier_artifacts": [], "revoked": [],
                           "withheld_privacy": withheld}
    for it in items:
        a = approved.get((it["item_sha256"], it["source_blob"]))
        if it["item_sha256"] in revoked:
            out["revoked"].append(it)
        elif a and (it["integrity"] != "SUSPECTED_CARRIER_ARTIFACT" or a.get("override_flag") is True):
            out["promoted"].append(it)
        elif it["integrity"] == "SUSPECTED_CARRIER_ARTIFACT":
            out["suspected_carrier_artifacts"].append(it)
        else:
            out["pending"].append(it)
    return out


def compile_section(root: Path, member: str, ev: dict[str, Any] | None = None) -> dict[str, Any]:
    ev = evaluate(root, member) if ev is None else ev
    keep = ("event", "date", "kind", "text", "provenance", "source_path", "source_blob", "item_sha256")
    rows = [{k: r[k] for k in keep} for r in ev["promoted"]]
    return {
        "schema": SCHEMA,
        "member": member,
        "law": LAW,
        "status": "OWNER_APPROVED_HISTORY" if rows else "AWAITING_OWNER_REVIEW",
        "ledger": ledger_path(root, member).relative_to(root).as_posix(),
        "ledger_authority": LEDGER_AUTHORITY,
        "history_events": [r for r in rows if r["kind"] == "HISTORY_EVENT"],
        "dialogue": [r for r in rows if r["kind"] == "DIALOGUE"],
        "counts": {k: len(v) for k, v in ev.items()},
        "private_continuity": "OFF",
        "use": "This member's approved history and voice evidence. Apply naturally in context; it is not a script, and carrier disclaimers are not this member's voice.",
    }


def write_card(root: Path, member: str, section: dict[str, Any]) -> tuple[Path, str]:
    card = home(root, member) / CARD
    data = json.loads(card.read_text(encoding="utf-8")) if card.is_file() else {"schema": CARD_SCHEMA, "member": member}
    if data.get("member") != member:
        raise SystemExit(f"{card.relative_to(root)} belongs to {data.get('member')!r}")
    if section["history_events"] or section["dialogue"]:
        data[SECTION] = section
        action = "WRITTEN"
    else:
        action = "REMOVED" if data.pop(SECTION, None) is not None else "NONE"
    card.parent.mkdir(parents=True, exist_ok=True)
    card.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return card, action


ARCHIVE_MEMBERS = Path("RavenOS/State/MemberContinuity/Members")
ARCHIVE_LABEL = "Jarvis-Private"


def import_archive(root: Path, archive: Path, member: str) -> dict[str, Any]:
    """Publish a member's approved history from the private archive. Approved items only.

    Deposits stay in the archive. The archive's own gate decides what is promoted (same rules,
    same ledger); this copies the promoted rows into the card and the ledger rows that approve
    them into the home's ledger, so member_packet can verify every row here. Source paths are
    prefixed with the archive's name. Withheld and pending items leave no content behind.
    """
    archive = archive.resolve()
    deposits = archive / ARCHIVE_MEMBERS / member / "Deposits"
    archived = archive / ARCHIVE_MEMBERS / member / "Reviews" / "OWNER-REVIEW.v2.json"
    if not deposits.is_dir() or not archived.is_file():
        raise SystemExit(f"archive has no deposits or review ledger for {member}")
    ev = evaluate(archive, member, deposits, archived)
    for row in ev["promoted"]:
        row["source_path"] = f"{ARCHIVE_LABEL}:{row['source_path']}"
    keep = {(r["item_sha256"], r["source_blob"]) for r in ev["promoted"]}
    old = load_ledger(archive, member, archived)
    ledger = {"schema": LEDGER_SCHEMA, "member": member, "authority": LEDGER_AUTHORITY, "imported_from": ARCHIVE_LABEL,
              "approved": [a for a in old["approved"] if (a.get("item_sha256"), a.get("source_blob")) in keep],
              "revoked": old["revoked"]}
    p = ledger_path(root, member)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(ledger, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    card, action = write_card(root, member, compile_section(root, member, ev))
    manifest = home(root, member) / "CANONICAL-SOURCE.json"
    if not manifest.is_file():
        manifest.write_text(json.dumps({"schema": "memberos.canonical-source.v1", "member": member,
                                        "home": f"MemberOS/Members/{member}/",
                                        "rooms": {"History": {}, "Approvals": {}}},
                                       indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"card": card.relative_to(root).as_posix(), "ledger": p.relative_to(root).as_posix(), "action": action,
            "counts": {k: len(v) for k, v in ev.items()}}


def _record(root, member, kind, recorded_by, instruction, events, item_hashes, override_flag=False):
    if not re.fullmatch(r"[A-Z][A-Z0-9_]{1,31}", recorded_by or ""):
        raise SystemExit("--recorded-by must name the recorder, e.g. CLAUDE_CODE or RAVEN_DIRECT")
    if not (instruction or "").strip():
        raise SystemExit("--instruction is required: quote or link Raven's instruction")
    items, _ = scan(root, member)
    by_event: dict[str, list[dict[str, Any]]] = {}
    for it in items:
        by_event.setdefault(it["event"], []).append(it)
    by_hash = {it["item_sha256"]: it for it in items}
    unknown = [e for e in events if e not in by_event] + [h for h in item_hashes if h not in by_hash]
    if unknown:
        raise SystemExit(f"unknown events/items for {member}: {unknown}")
    chosen: list[dict[str, Any]] = []
    for e in events:  # event approval expands to the exact items present now
        chosen += [it for it in by_event[e] if kind == "revoked" or it["integrity"] != "SUSPECTED_CARRIER_ARTIFACT"]
    chosen += [by_hash[h] for h in item_hashes]
    if kind == "approved":
        flagged = [it["item_sha256"] for it in chosen if it["integrity"] == "SUSPECTED_CARRIER_ARTIFACT"]
        if flagged and not override_flag:
            raise SystemExit(f"suspected carrier artifacts need --override-flag: {flagged}")
    ledger = load_ledger(root, member)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    have = {(r["item_sha256"], r.get("source_blob")) for r in ledger[kind]}
    for it in chosen:
        if (it["item_sha256"], it["source_blob"] if kind == "approved" else None) in have:
            continue
        row = {"event": it["event"], "item_sha256": it["item_sha256"], "recorded_by": recorded_by,
               "recorded_at": now, "instruction": instruction.strip()[:500]}
        if kind == "approved":
            row.update(source_blob=it["source_blob"], override_flag=bool(override_flag and it["integrity"] == "SUSPECTED_CARRIER_ARTIFACT"))
        else:
            row["source_blob"] = None
        ledger[kind].append(row)
    p = ledger_path(root, member)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(ledger, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return p, len(chosen)


def approve(root, member, recorded_by, instruction, events=(), items=(), override_flag=False):
    return _record(root, member, "approved", recorded_by, instruction, list(events), list(items), override_flag)


def revoke(root, member, recorded_by, instruction, events=(), items=()):
    return _record(root, member, "revoked", recorded_by, instruction, list(events), list(items))


def review_markdown(root: Path, member: str) -> str:
    ev = evaluate(root, member)
    lines = [f"# {member}: saved history review", "",
             f"Pending: {len(ev['pending'])} · promoted: {len(ev['promoted'])} · suspected carrier artifacts: "
             f"{len(ev['suspected_carrier_artifacts'])} · revoked: {len(ev['revoked'])} · "
             f"withheld for privacy (not shown): {len(ev['withheld_privacy'])}", ""]
    groups: dict[str, list[dict[str, Any]]] = {}
    for it in ev["pending"] + ev["suspected_carrier_artifacts"]:
        groups.setdefault(it["event"], []).append(it)
    for e, rows in sorted(groups.items(), key=lambda kv: (str(kv[1][0]["date"]), kv[0])):
        r0 = rows[0]
        lines += [f"## {r0['date']} · `{e}`", f"Source: `{r0['source_path']}` (blob `{r0['source_blob'][:12]}`)", ""]
        for r in rows:
            label = "Event" if r["kind"] == "HISTORY_EVENT" else member.title()
            flag = f" ⚠ suspected carrier artifact ({', '.join(r['signals'])})" if r["signals"] else ""
            drift = f" · review note ({', '.join(r.get('review_signals') or [])})" if r["integrity"] == "REGISTER_DRIFT_REVIEW" else ""
            lines.append(f"- **{label}:** {r['text']}{flag}{drift}  \n  item `{r['item_sha256'][:16]}`")
        lines.append("")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check"); c.add_argument("--text", required=True)
    r = sub.add_parser("review"); r.add_argument("member"); r.add_argument("--markdown", action="store_true")
    k = sub.add_parser("compile"); k.add_argument("member"); k.add_argument("--write", action="store_true")
    i = sub.add_parser("import-archive"); i.add_argument("member"); i.add_argument("--archive", required=True)
    for name in ("approve", "revoke"):
        a = sub.add_parser(name); a.add_argument("member")
        a.add_argument("--recorded-by", required=True); a.add_argument("--instruction", required=True)
        a.add_argument("--event", action="append", default=[]); a.add_argument("--item", action="append", default=[])
        if name == "approve":
            a.add_argument("--override-flag", action="store_true")
    args = ap.parse_args(argv)
    if args.cmd == "check":
        print(json.dumps(classify(args.text), indent=2)); return 0
    root = repo_root()
    member = member_id(args.member)
    if args.cmd == "review":
        if args.markdown:
            print(review_markdown(root, member)); return 0
        ev = evaluate(root, member)
        view = {k: [{"kind": x.get("kind"), "event": x.get("event"), "integrity": x.get("integrity"),
                     "item": (x.get("item_sha256") or "")[:16], "text": x.get("text", "")[:160]} for x in v]
                for k, v in ev.items() if k != "withheld_privacy"}
        print(json.dumps({"member": member, "counts": {k: len(v) for k, v in ev.items()}, **view}, indent=2, ensure_ascii=False))
        return 0
    if args.cmd == "import-archive":
        print(json.dumps(import_archive(root, Path(args.archive), member), indent=2)); return 0
    if args.cmd == "compile":
        section = compile_section(root, member)
        if args.write:
            if not (home(root, member) / DEPOSITS).is_dir():
                raise SystemExit(f"no deposits in {member}'s home: compiling here would erase imported history; "
                                 "use import-archive")
            card, action = write_card(root, member, section)
            print(json.dumps({"card": card.relative_to(root).as_posix(), "action": action, "counts": section["counts"]}, indent=2))
        else:
            print(json.dumps(section, indent=2, ensure_ascii=False))
        return 0
    fn = approve if args.cmd == "approve" else revoke
    extra = {"override_flag": args.override_flag} if args.cmd == "approve" else {}
    p, n = fn(root, member, args.recorded_by, args.instruction, args.event, args.item, **extra)
    print(json.dumps({"ledger": p.relative_to(root).as_posix(), "items": n}, indent=2)); return 0


if __name__ == "__main__":
    sys.exit(main())
