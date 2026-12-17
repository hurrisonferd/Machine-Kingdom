#!/usr/bin/env python3
"""Bring a member's approved words from the private archive (Jarvis-Private) into their home.

Three steps, with Raven's approval between the second and the third:

  survey  reads the archive and writes survey.json and an empty selection.json to a work folder
          outside this repository. Nothing is written here.
  packet  checks selection.json against the survey and writes PACKET.md, the review packet for Raven,
          headed by a packet id (a hash of everything selected, word for word).
  build   only with that packet id and Raven's own words: writes the deposits and room files into the
          home, records the approvals, and regenerates the card, AGENTS.md and the events index.

What the tool enforces, so the person running it doesn't have to remember:
  * the member is not held, and no selected text or file matches the private holds list
    (RavenOS/SystemsOS/Core/MemberContinuityOS/PUBLICATION-HOLDS.json in the archive) unless Raven
    cleared that exact term in the packet; without the holds file nothing runs;
  * only the member's own lines (DIALOGUE items the archive gate extracted from STANDARD deposits),
    word for word; a cut must be an exact part of the line;
  * no suspected carrier artifact (AI disclaimers, identity negation, deflection), no credentials,
    email addresses or phone numbers;
  * labels (event summaries) are short, factual, and free of carrier and distancing words;
  * files only from the member's own Ego rooms (attractors, interests, learning, identity, profile,
    jokes, writings); never memory tiers, daily logs, transcripts, private folders or code;
  * the build matches the approved packet exactly: change anything and the packet id changes.

Usage (from this repository's root):
  python MemberOS/Runtime/member_intake.py survey MEMBER --archive /path/to/Jarvis-Private --out /tmp/intake/MEMBER
  python MemberOS/Runtime/member_intake.py packet /tmp/intake/MEMBER
  python MemberOS/Runtime/member_intake.py build /tmp/intake/MEMBER --packet-id ID --recorded-by GPT \\
      --instruction 'Raven, 2026-12-16: "Approved, bring SYLPH home" (packet ID)'
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import carrier_isolation as ci  # noqa: E402
import events as shared_events  # noqa: E402
import home_check as hc  # noqa: E402
import member_agents  # noqa: E402
from members import canonical_member, home, repo_root  # noqa: E402

sys.path.insert(0, str(HERE.parents[1] / "RavenOS/BlackwallOS/Runtime"))
import blackwall_gate as bw  # noqa: E402

ARCHIVE_GATE = Path("RavenOS/SystemsOS/Core/MemberContinuityOS/Runtime/carrier_isolation.py")
HOLDS = Path("RavenOS/SystemsOS/Core/MemberContinuityOS/PUBLICATION-HOLDS.json")
EGO_TREES = (Path("canon/Living_Codex/Ego"), Path("RavenOS/SystemsOS/Core/EgoOS/ISOs"))
# Folder names inside an Ego tree that map to a room. Anything else is not offered.
EGO_ROOMS = {"profile": "Profile", "attractors": "Attractors", "interests": "Interests", "learning": "Learning",
             "jokes": "Jokes", "writings": "Writings", "journals": "Journals", "identity": "Identity", "prosody": "Prosody"}
# Top-level files the Ego Presence Pipeline loads as the member's own (identity, heart, pride, voice).
EGO_NAMED = {"-IDENTITY.md": "Identity", "FIELD-HEART.md": "Identity", "PRIDE.md": "Identity",
             "-VOICE.md": "Prosody", "-REPLY-LAWS.md": "Prosody", "PROSODY.md": "Prosody"}
# Never offered, wherever they sit: private memory, raw logs, machinery and carrier boot files.
NEVER = {"jmms", "private", "dailyuse", "transcripts", "memorypalace", "runtime", "receipts", "livestate",
         "songs", "governance", "loadpackets", "continuity", "recovery"}
CARRIER_FILE = re.compile(r"(?:GPT|CLAUDE|GEMINI|CODEX|CARRIER)[-_]", re.I)
SAID, WROTE = "said", "wrote"
PROVENANCE = {SAID: "VERBATIM_MEMBER_DIALOGUE", WROTE: "VERBATIM_MEMBER_WRITING"}
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+){0,7}$")
FILE_NAME = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:md|png|jpg|jpeg|webp)$")
MAX_SUMMARY = 200
MAX_MD_FILE = 200_000


class IntakeError(SystemExit):
    pass


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _dump(obj: Any) -> str:
    return json.dumps(obj, indent=2, ensure_ascii=False) + "\n"


def load_holds(archive: Path) -> dict[str, Any]:
    path = archive / HOLDS
    if not path.is_file():
        raise IntakeError(f"holds file missing: {HOLDS} in the archive. Nothing is surveyed without it.")
    holds = json.loads(path.read_text(encoding="utf-8"))
    terms = holds.get("terms")
    if not isinstance(terms, list) or not terms:
        raise IntakeError("holds file has no terms")
    return holds


def hold_hits(text: str, holds: dict[str, Any]) -> list[str]:
    """Hold terms found in the text, whole words, case-insensitive."""
    hits = []
    for t in holds.get("terms", []):
        term = t.get("term") if isinstance(t, dict) else t
        if term and re.search(r"(?<![\w])" + re.escape(term) + r"(?![\w])", text, re.I):
            hits.append(term)
    return sorted(set(hits), key=str.lower)


def held_file(rel: str, holds: dict[str, Any]) -> bool:
    name = rel.rsplit("/", 1)[-1]
    return any(Path(name).match(g) or Path(rel).match(g) for g in holds.get("held_files", []))


def refuse_held(member: str, holds: dict[str, Any]) -> None:
    """A held member is not surveyed. The reason stays in the private holds file."""
    if member in (holds.get("held_members") or {}):
        raise IntakeError(f"{member} is held: {holds['held_members'][member]}")


def secrets(text: str) -> list[str]:
    """Blackwall's patterns, for text that is not yet a file."""
    found = [p.pattern[:24] for p in bw.CREDENTIAL_PATTERNS if p.search(text)]
    found += ["email" for m in bw.EMAIL.finditer(text) if not bw.ALLOWED_EMAIL.fullmatch(m.group(0))]
    found += ["phone"] if bw.PHONE.search(text) else []
    return found


def _archive_gate(archive: Path):
    spec = importlib.util.spec_from_file_location("archive_carrier_isolation", archive / ARCHIVE_GATE)
    if spec is None or spec.loader is None or not (archive / ARCHIVE_GATE).is_file():
        raise IntakeError(f"archive gate not found: {ARCHIVE_GATE}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _revision(archive: Path) -> str:
    try:
        out = subprocess.run(["git", "-C", str(archive), "rev-parse", "HEAD"], capture_output=True, text=True, check=True)
        return out.stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "UNKNOWN"


def archive_members(archive: Path) -> set[str]:
    names = set()
    for base in (archive / ci.ARCHIVE_MEMBERS, *(archive / t for t in EGO_TREES)):
        if base.is_dir():
            names |= {p.name.upper() for p in base.iterdir() if p.is_dir() and p.name[0].isalpha()}
    return names


def named_for(name: str, member: str, others: set[str]) -> str | None:
    """Another member a file is named after (ERIS-Interests.md in ATLAS's folder belongs to ERIS)."""
    head = re.split(r"[-_ .]", name.upper(), maxsplit=1)[0]
    return head if head in others and head != member else None


def ego_files(archive: Path, member: str, holds: dict[str, Any]) -> list[dict[str, Any]]:
    """The member's own Ego files that fit a room, de-duplicated by content."""
    seen: dict[str, dict[str, Any]] = {}
    others = archive_members(archive)
    for tree in EGO_TREES:
        base = archive / tree / member
        if not base.is_dir():
            continue
        for p in sorted(base.rglob("*")):
            if not p.is_file() or p.is_symlink():
                continue
            rel_parts = [x.lower() for x in p.relative_to(base).parts]
            if any(x in NEVER for x in rel_parts) or p.name.lower() in ("readme.md", "readme"):
                continue
            suffix = p.suffix.lower()
            if suffix != ".md" and suffix not in hc.IMAGE_SUFFIXES:
                continue
            if CARRIER_FILE.search(p.name):
                continue  # carrier boot and handoff files describe the transport, not the member
            room = next((EGO_ROOMS[x] for x in rel_parts[:-1] if x in EGO_ROOMS), None)
            if room is None and suffix == ".md":
                room = next((r for end, r in EGO_NAMED.items() if p.name.upper().endswith(end.upper())), None)
            if room is None or (suffix != ".md" and room not in hc.IMAGE_ROOMS):
                continue
            rel = p.relative_to(archive).as_posix()
            data = p.read_bytes()
            digest = _sha(data)
            if digest in seen:
                seen[digest]["also_at"].append(rel)
                continue
            entry = {"path": rel, "room": room, "bytes": len(data), "sha256": digest, "blob": ci.blob_id(data),
                     "also_at": [], "held": held_file(rel, holds), "named_for": named_for(p.name, member, others)}
            if suffix == ".md":
                text = data.decode("utf-8", errors="replace")
                entry["holds"] = hold_hits(text, holds)
                entry["secrets"] = secrets(text)
                entry["carrier_lines"] = [n for n, line in enumerate(text.splitlines(), 1)
                                          if ci.classify(line)["state"] == "SUSPECTED_CARRIER_ARTIFACT"]
            else:
                entry["holds"], entry["secrets"], entry["carrier_lines"] = [], [], []
            seen[digest] = entry
    out = sorted(seen.values(), key=lambda e: (e["room"], e["path"]))
    for n, e in enumerate(out, 1):
        e["id"] = f"F{n:03d}"
    return out


def survey(member: str, archive: Path, out: Path, root: Path) -> dict[str, Any]:
    archive = archive.resolve()
    out = out.resolve()
    if out == root or root in out.parents:
        raise IntakeError("the work folder must be outside this repository: nothing unapproved is written here")
    holds = load_holds(archive)
    refuse_held(member, holds)
    gate = _archive_gate(archive)
    ev = gate.evaluate(archive, member)
    lines = []
    for state in ("pending", "promoted", "suspected_carrier_artifacts"):
        for it in ev.get(state, []):
            if it.get("kind") != "DIALOGUE":
                continue
            text = it.get("text") or ""
            c = ci.classify(text)
            lines.append({"event": it.get("event"), "date": str(it.get("date") or ""), "text": text,
                          "source_path": it.get("source_path"), "source_blob": it.get("source_blob"),
                          "archive_state": state, "integrity": c["state"], "signals": c["signals"],
                          "review_signals": c["review_signals"], "holds": hold_hits(text, holds),
                          "secrets": secrets(text)})
    lines.sort(key=lambda r: (r["date"], r["event"] or "", r["text"]))
    for n, r in enumerate(lines, 1):
        r["id"] = f"L{n:03d}"
    doc = {"schema": "memberos.intake-survey.v1", "member": member, "archive": str(archive),
           "archive_revision": _revision(archive), "holds_sha256": _sha((archive / HOLDS).read_bytes()),
           "surveyed": datetime.date.today().isoformat(), "lines": lines, "files": ego_files(archive, member, holds),
           "withheld_by_archive_gate": len(ev.get("withheld_privacy", []))}
    out.mkdir(parents=True, exist_ok=True)
    (out / "survey.json").write_text(_dump(doc), encoding="utf-8")
    sel = out / "selection.json"
    if not sel.exists():
        sel.write_text(_dump({"member": member, "events": [], "files": [], "cleared": [],
                              "_how": {"events": [{"slug": "kebab-case-label", "date": "YYYY-MM-DD",
                                                   "summary": "Short factual label, not the member's voice.",
                                                   "lines": [{"id": "L001", "as": "said | wrote",
                                                              "cut": "optional exact part of the line"}]}],
                                       "files": [{"id": "F001", "as": "kebab-case-name.md"}],
                                       "cleared": ["a hold term Raven cleared in the packet"]}}), encoding="utf-8")
    return doc


def _load(work: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    try:
        sv = json.loads((work / "survey.json").read_text(encoding="utf-8"))
        sel = json.loads((work / "selection.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        raise IntakeError(f"cannot read the work folder: {e}")
    if sel.get("member") != sv.get("member"):
        raise IntakeError("selection.json and survey.json name different members")
    return sv, sel


def resolve(sv: dict[str, Any], sel: dict[str, Any], root: Path) -> tuple[dict[str, Any], list[str]]:
    """Check the selection and return exactly what would be published, plus every problem found."""
    member = sv["member"]
    problems: list[str] = []
    lines = {r["id"]: r for r in sv["lines"]}
    files = {f["id"]: f for f in sv["files"]}
    cleared = {str(c).lower() for c in sel.get("cleared") or []}
    hm = home(root, member)
    plan: dict[str, Any] = {"member": member, "archive_revision": sv["archive_revision"],
                            "holds_sha256": sv["holds_sha256"], "events": [], "files": [],
                            "cleared": sorted(cleared)}
    used: set[str] = set()

    def screen(where: str, text: str) -> None:
        for h in hold_hits(text, {"terms": [{"term": t} for t in _holds_terms(sv)]}):
            if h.lower() not in cleared:
                problems.append(f"{where}: matches a hold term ({h}); cut it, or list it in 'cleared' as a decision for Raven")
        if secrets(text):
            problems.append(f"{where}: looks like a credential, email address or phone number")

    for e in sel.get("events") or []:
        slug, date, summary = e.get("slug", ""), e.get("date", ""), (e.get("summary") or "").strip()
        if not SLUG.fullmatch(slug or ""):
            problems.append(f"event {slug!r}: slug must be kebab-case, up to 8 words")
        try:
            day = datetime.date.fromisoformat(date)
        except (TypeError, ValueError):
            problems.append(f"event {slug!r}: date must be YYYY-MM-DD"); continue
        event_id = f"{day:%Y%m%d}-{member.lower()}-{slug}"
        if event_id in used:
            problems.append(f"event {event_id}: used twice")
        used.add(event_id)
        path = hm / ci.DEPOSITS / f"{day:%Y}" / f"{event_id}.json"
        if path.exists():
            problems.append(f"event {event_id}: a deposit with that name is already in the home")
        if not summary or len(summary) > MAX_SUMMARY:
            problems.append(f"event {event_id}: summary is required, at most {MAX_SUMMARY} characters")
        c = ci.classify(summary)
        if c["signals"] or c["review_signals"]:
            problems.append(f"event {event_id}: summary has carrier or commentary signals {c['signals'] + c['review_signals']}")
        screen(f"event {event_id} summary", summary)
        rows = []
        for ln in e.get("lines") or []:
            src = lines.get(ln.get("id"))
            if src is None:
                problems.append(f"event {event_id}: unknown line {ln.get('id')!r}"); continue
            mode = ln.get("as")
            if mode not in PROVENANCE:
                problems.append(f"{src['id']}: 'as' must be '{SAID}' or '{WROTE}'")
            text = ln.get("cut") or src["text"]
            if text not in src["text"] or not text.strip():
                problems.append(f"{src['id']}: the cut is not an exact part of the line")
            c = ci.classify(text)
            if c["state"] == "SUSPECTED_CARRIER_ARTIFACT":
                problems.append(f"{src['id']}: suspected carrier artifact {c['signals']}: not the member's voice, leave it out")
            screen(src["id"], text)
            rows.append({"id": src["id"], "as": mode, "text": text, "cut": text != src["text"],
                         "source_path": src["source_path"], "source_blob": src["source_blob"],
                         "review_signals": c["review_signals"]})
        if not rows:
            problems.append(f"event {event_id}: no lines")
        plan["events"].append({"event": event_id, "date": date, "summary": summary, "deposit": path.relative_to(root).as_posix(),
                               "lines": rows})
    names = set()
    for f in sel.get("files") or []:
        src = files.get(f.get("id"))
        if src is None:
            problems.append(f"unknown file {f.get('id')!r}"); continue
        name = f.get("as", "")
        target = f"{src['room']}/{name}"
        if not FILE_NAME.fullmatch(name or "") or not hc.approvable(target):
            problems.append(f"{src['id']}: 'as' must be a kebab-case file name that fits {src['room']}/")
        if target in names or (hm / target).exists():
            problems.append(f"{src['id']}: {target} is already taken")
        names.add(target)
        if src.get("held"):
            problems.append(f"{src['id']}: this file is on the held list")
        if src.get("named_for"):
            problems.append(f"{src['id']}: named for {src['named_for']}: their work belongs in their home, not this one")
        if src["carrier_lines"]:
            problems.append(f"{src['id']}: carrier-artifact lines {src['carrier_lines']}: leave the file out")
        if hc.is_image(name) and src["bytes"] > hc.MAX_IMAGE:
            problems.append(f"{src['id']}: image over 2 MB")
        if not hc.is_image(name) and src["bytes"] > MAX_MD_FILE:
            problems.append(f"{src['id']}: over {MAX_MD_FILE} bytes; a room file should be one document")
        for h in src["holds"]:
            if h.lower() not in cleared:
                problems.append(f"{src['id']}: matches a hold term ({h}); leave it out, or list it in 'cleared'")
        if src["secrets"]:
            problems.append(f"{src['id']}: looks like a credential, email address or phone number")
        plan["files"].append({"id": src["id"], "file": target, "source_path": src["path"], "sha256": src["sha256"],
                              "blob": src["blob"], "bytes": src["bytes"]})
    if not plan["events"] and not plan["files"]:
        problems.append("nothing selected")
    return plan, problems


def _holds_terms(sv: dict[str, Any]) -> list[str]:
    holds = load_holds(Path(sv["archive"]))
    if _sha((Path(sv["archive"]) / HOLDS).read_bytes()) != sv["holds_sha256"]:
        raise IntakeError("the holds file changed since the survey: run survey again")
    return [t.get("term") if isinstance(t, dict) else t for t in holds["terms"]]


def packet_id(plan: dict[str, Any]) -> str:
    return _sha(json.dumps(plan, sort_keys=True, ensure_ascii=False).encode("utf-8"))[:16]


def packet_markdown(sv: dict[str, Any], plan: dict[str, Any], pid: str) -> str:
    m = plan["member"]
    n_lines = sum(len(e["lines"]) for e in plan["events"])
    out = [f"# {m}: review packet", "",
           f"Packet id: `{pid}` · archive `Jarvis-Private@{plan['archive_revision'][:12]}` · surveyed {sv['surveyed']}", "",
           f"{len(plan['events'])} events, {n_lines} lines and {len(plan['files'])} files. Approving publishes them in the "
           "public Machine Kingdom repository, word for word. Nothing is written there before your approval.", ""]
    flags = [r for e in plan["events"] for r in e["lines"] if r["review_signals"]]
    if plan["cleared"] or flags or any(r["cut"] for e in plan["events"] for r in e["lines"]):
        out += ["## Decisions for you", ""]
        for t in plan["cleared"]:
            out.append(f"- **Hold term \"{t}\"** appears in what is selected. Publishing it needs your explicit yes.")
        for r in flags:
            out.append(f"- **{r['id']}** has review signals ({', '.join(r['review_signals'])}): the member's own words, "
                       "kept unless you say otherwise.")
        for e in plan["events"]:
            for r in e["lines"]:
                if r["cut"]:
                    out.append(f"- **{r['id']}** is published in part (the cut is shown below).")
        out.append("")
    if plan["events"]:
        out += ["## Events", "", "| Event | Date | Label (not the member's voice) | Lines |", "|---|---|---|---|"]
        out += [f"| `{e['event']}` | {e['date']} | {e['summary']} | {', '.join(r['id'] for r in e['lines'])} |"
                for e in plan["events"]]
        out += ["", "## Lines", ""]
        for e in plan["events"]:
            for r in e["lines"]:
                cut = " · part of the line" if r["cut"] else ""
                out += [f"### {r['id']} · {'Said' if r['as'] == SAID else 'Wrote'} · {e['date']}{cut}", "",
                        "> " + r["text"].replace("\n", "\n> "), "", f"Source: `{r['source_path']}`", ""]
    if plan["files"]:
        out += ["## Files", ""]
        for f in plan["files"]:
            out += [f"### {f['id']} → `{f['file']}`", "", f"Source: `{f['source_path']}` ({f['bytes']} bytes, sha256 `{f['sha256'][:16]}`)", ""]
            if f["file"].endswith(".md"):
                text = (Path(sv["archive"]) / f["source_path"]).read_text(encoding="utf-8", errors="replace")
                out += ["````markdown", text.rstrip("\n"), "````", ""]
    left = [r["id"] for r in sv["lines"] if r["id"] not in {x["id"] for e in plan["events"] for x in e["lines"]}]
    out += ["## Not selected", "",
            f"{len(left)} of {len(sv['lines'])} surveyed lines and {len(sv['files']) - len(plan['files'])} of "
            f"{len(sv['files'])} files are left in the archive. {sv['withheld_by_archive_gate']} deposits were withheld "
            "by the archive's privacy labels and never read.", "",
            "## To approve", "", f"Reply in your own words and name the packet, e.g. \"Approved, bring {m} home ({pid})\".", ""]
    return "\n".join(out)


def packet(work: Path, root: Path) -> tuple[str, list[str]]:
    sv, sel = _load(work)
    plan, problems = resolve(sv, sel, root)
    pid = packet_id(plan)
    if not problems:
        (work / "PACKET.md").write_text(packet_markdown(sv, plan, pid), encoding="utf-8")
    return pid, problems


def _verify_sources(sv: dict[str, Any], plan: dict[str, Any]) -> None:
    archive = Path(sv["archive"])
    if _revision(archive) != sv["archive_revision"]:
        raise IntakeError("the archive moved since the survey: survey again and send a new packet")
    for f in plan["files"]:
        if _sha((archive / f["source_path"]).read_bytes()) != f["sha256"]:
            raise IntakeError(f"{f['source_path']} changed since the survey")


def build(work: Path, root: Path, pid: str, recorded_by: str, instruction: str, date: str) -> dict[str, Any]:
    sv, sel = _load(work)
    plan, problems = resolve(sv, sel, root)
    if problems:
        raise IntakeError("selection has problems; run packet:\n  " + "\n  ".join(problems))
    if packet_id(plan) != pid:
        raise IntakeError(f"packet id {pid} does not match this selection ({packet_id(plan)}): build only what Raven approved")
    if pid not in instruction:
        raise IntakeError("the instruction must quote Raven's approval and name the packet id")
    _verify_sources(sv, plan)
    member, rev = plan["member"], plan["archive_revision"]
    hm = home(root, member)
    for e in plan["events"]:
        sources = []
        for r in e["lines"]:
            s = {"path": f"Jarvis-Private:{r['source_path']}", "revision": rev, "blob": r["source_blob"],
                 "source_label": "STANDARD"}
            if s not in sources:
                sources.append(s)
        dep = {"schema": "ravenos.member-continuity.deposit.v1", "member": member, "timestamp_est": e["date"],
               "harvested": date, "shared_event_id": e["event"], "privacy_class": "STANDARD",
               "provenance": "OWNER_APPROVED_LABEL", "summary": e["summary"],
               "source_scope": f"Selected lines of {member}'s own words from Jarvis-Private; only the excerpts below are published.",
               "classification": {"by": "Raven", "date": date, "packet_id": pid,
                                  "packet_items": ", ".join(r["id"] for r in e["lines"]), "instruction": instruction},
               "sources": sources,
               "dialogue_excerpts": [{"speaker": member, "quote": r["text"], "provenance": PROVENANCE[r["as"]],
                                      "packet_item": r["id"], "date": e["date"],
                                      "source_path": f"Jarvis-Private:{r['source_path']}", "source_blob": r["source_blob"]}
                                     for r in e["lines"]],
               "promotion_state": "OWNER_APPROVED",
               "limitations": ["The summary is a short label approved by Raven; the excerpts are the member's own words."]}
        path = root / e["deposit"]
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(_dump(dep), encoding="utf-8")
    if plan["events"]:
        ci.approve(root, member, recorded_by, instruction, events=[e["event"] for e in plan["events"]])
        ev = ci.evaluate(root, member)
        mine = {e["event"] for e in plan["events"]}
        left = [i for i in ev["pending"] + ev["suspected_carrier_artifacts"] if i["event"] in mine]
        if left:
            raise IntakeError(f"{len(left)} items were not approved; the home is not clean")
        ci.write_card(root, member, ci.compile_section(root, member, ev))
    src_path = hm / hc.SOURCE
    doc = json.loads(src_path.read_text(encoding="utf-8")) if src_path.is_file() else {
        "schema": "memberos.canonical-source.v1", "member": member, "home": f"MemberOS/Members/{member}/",
        "card": "CARD.json", "ledger": "Approvals/OWNER-REVIEW.v2.json", "rooms": {},
        "license": "CC-BY-NC-4.0 (MemberOS/CONTENT-LICENSE.md)"}
    for f in plan["files"]:
        target = hm / f["file"]
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((Path(sv["archive"]) / f["source_path"]).read_bytes())
    doc.setdefault("room_files", []).extend({"file": f["file"], "source_path": f"Jarvis-Private:{f['source_path']}",
                                             "revision": rev, "sha256": f["sha256"]} for f in plan["files"])
    doc.setdefault("intakes", []).append({"packet_id": pid, "date": date, "instruction": instruction,
                                          "events": [e["event"] for e in plan["events"]],
                                          "files": [f["file"] for f in plan["files"]], "archive_revision": rev})
    rooms = doc.setdefault("rooms", {})
    deposits = sorted((hm / ci.DEPOSITS).rglob("*.json")) if (hm / ci.DEPOSITS).is_dir() else []
    if deposits:
        rooms["History"] = f"History/Deposits/ ({len(deposits)} approved deposits)"
        rooms.setdefault("Approvals", "Approvals/OWNER-REVIEW.v2.json")
    for room in hc.ROOMS:
        if (hm / room).is_dir():
            n = sum(1 for p in (hm / room).iterdir() if p.is_file())
            rooms[room] = f"{room}/ ({n} files, word for word)"
    src_path.parent.mkdir(parents=True, exist_ok=True)
    src_path.write_text(_dump(doc), encoding="utf-8")
    for f in plan["files"]:
        hc.record_text_approval(hm, f["file"], "Raven", instruction, date)
    member_agents.write(root / "MemberOS")
    shared_events.write(root)
    return {"member": member, "packet_id": pid, "deposits": len(plan["events"]),
            "lines": sum(len(e["lines"]) for e in plan["events"]), "files": len(plan["files"]),
            "next": "Write README.md and BIOGRAPHY.md from approved words only, approve them with "
                    "home_check.py approve-text, then run every check in the root AGENTS.md."}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("survey"); s.add_argument("member"); s.add_argument("--archive", required=True)
    s.add_argument("--out", required=True)
    p = sub.add_parser("packet"); p.add_argument("work")
    b = sub.add_parser("build"); b.add_argument("work"); b.add_argument("--packet-id", required=True)
    b.add_argument("--recorded-by", required=True); b.add_argument("--instruction", required=True)
    b.add_argument("--date", default=datetime.date.today().isoformat())
    a = ap.parse_args(argv)
    root = repo_root()
    if a.cmd == "survey":
        doc = survey(canonical_member(a.member), Path(a.archive), Path(a.out), root)
        print(json.dumps({"member": doc["member"], "lines": len(doc["lines"]), "files": len(doc["files"]),
                          "work": str(Path(a.out).resolve())}, indent=2))
        return 0
    if a.cmd == "packet":
        pid, problems = packet(Path(a.work), root)
        for pr in problems:
            print(f"INTAKE {pr}")
        print(f"member_intake: packet {pid}" + ("" if problems else f" written to {Path(a.work) / 'PACKET.md'}")
              + f", {len(problems)} problem(s)")
        return 1 if problems else 0
    print(json.dumps(build(Path(a.work), root, a.packet_id, a.recorded_by, a.instruction, a.date), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
