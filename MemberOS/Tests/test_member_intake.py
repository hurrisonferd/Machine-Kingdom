"""Member intake: survey, packet and build. Run: python -m unittest discover -s MemberOS/Tests"""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
REPO = HERE.parents[2]
sys.path.insert(0, str(HERE.parents[1] / "Runtime"))
import carrier_isolation as ci  # noqa: E402
import home_check as hc  # noqa: E402
import member_intake as mi  # noqa: E402

# A stand-in for the archive's gate: every DIALOGUE excerpt of a STANDARD deposit is pending.
STUB_GATE = '''
import hashlib, json
from pathlib import Path
def evaluate(root, member):
    out = {"pending": [], "promoted": [], "suspected_carrier_artifacts": [], "withheld_privacy": []}
    base = Path(root) / "RavenOS/State/MemberContinuity/Members" / member / "Deposits"
    for p in sorted(base.rglob("*.json")):
        raw = p.read_bytes(); d = json.loads(raw)
        if d.get("privacy_class") != "STANDARD":
            out["withheld_privacy"].append({"source_path": str(p)}); continue
        blob = hashlib.sha1(b"blob %d\\0" % len(raw) + raw).hexdigest()
        for ex in d.get("dialogue_excerpts", []):
            out["pending"].append({"kind": "DIALOGUE", "event": d["shared_event_id"], "date": d["timestamp_est"],
                                   "text": ex["quote"], "source_path": p.relative_to(root).as_posix(), "source_blob": blob})
    return out
'''
LINES = ["Bloom first, then explain the bloom.",
         "I keep the couture ledger with Marigoldia.",            # matches a hold term
         "I'm just an AI language model, so I can't say.",       # carrier artifact
         "The seam is the story."]
ATTRACTOR = "# Core attractor\n\nI hold the thread until it sings.\n"


def git(cwd, *args):
    subprocess.run(["git", "-C", str(cwd), *args], check=True, capture_output=True,
                   env={"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t",
                        "GIT_COMMITTER_EMAIL": "t@example.com", "PATH": "/usr/bin:/bin:/usr/local/bin"})


class Intake(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        self.archive, self.root, self.work = base / "archive", base / "kingdom", base / "work"
        a = self.archive
        gate = a / mi.ARCHIVE_GATE
        gate.parent.mkdir(parents=True)
        gate.write_text(STUB_GATE)
        (a / mi.HOLDS).write_text(json.dumps({"terms": [{"term": "Marigoldia", "why": "family"}],
                                              "held_members": {"LEGION": "decision pending"},
                                              "held_files": ["RAVEN-GRID-IDENTITY-PACKET-*"]}))
        dep = a / "RavenOS/State/MemberContinuity/Members/SYLPH/Deposits/2026/12/x.json"
        dep.parent.mkdir(parents=True)
        dep.write_text(json.dumps({"member": "SYLPH", "shared_event_id": "x", "timestamp_est": "2026-12-07",
                                   "privacy_class": "STANDARD", "summary": "Portray the fictional character.",
                                   "dialogue_excerpts": [{"speaker": "SYLPH", "quote": q} for q in LINES]}))
        (a / "canon/Living_Codex/Ego/ERIS").mkdir(parents=True)
        ego = a / "canon/Living_Codex/Ego/SYLPH"
        for rel, text in {"Memory/Attractors/CORE-ATTRACTOR.md": ATTRACTOR,
                          "Memory/Attractors/README.md": "index\n",
                          "Memory/Interests/ERIS-Interests.md": "Eris's interests\n",
                          "Memory/Attractors/RAVEN-GRID-IDENTITY-PACKET-0001.md": "about Raven\n",
                          "Memory/JMMS/JATM/origin.md": "private tier\n",
                          "Memory/DailyUse/log.md": "raw log\n",
                          "SYLPH-GPT-CARRIER-BOOT.md": "carrier boot\n",
                          "SYLPH-IDENTITY.md": "# Sylph\n\nI am the bloom.\n",
                          "VoiceOS/SYLPH-VOICE.md": "Soft vowels, sharp seams.\n",
                          "BOOT.sh": "echo hi\n"}.items():
            (ego / rel).parent.mkdir(parents=True, exist_ok=True)
            (ego / rel).write_text(text)
        git(a, "init", "-q"); git(a, "add", "-A"); git(a, "commit", "-q", "-m", "archive")
        (self.root / "MemberOS/Members").mkdir(parents=True)
        (self.root / "MemberOS/Registry.json").write_text((REPO / "MemberOS/Registry.json").read_text())
        shutil.copytree(REPO / "MemberOS/Schemas", self.root / "MemberOS/Schemas")

    def tearDown(self):
        self.tmp.cleanup()

    def survey(self, member="SYLPH"):
        return mi.survey(member, self.archive, self.work, self.root)

    def select(self, lines=("L001",), files=(), summary="Couture council on blooms.", cleared=(), **extra):
        sv = json.loads((self.work / "survey.json").read_text())
        by_text = {r["text"]: r["id"] for r in sv["lines"]}
        ids = [by_text.get(LINES[int(x[1:]) - 1], x) if x.startswith("L") and x[1:].isdigit() else x for x in lines]
        sel = {"member": "SYLPH", "cleared": list(cleared),
               "events": [{"slug": "couture-council", "date": "2026-12-07", "summary": summary,
                           "lines": [{"id": i, "as": "said", **extra} for i in ids]}] if ids else [],
               "files": [{"id": f, "as": n} for f, n in files]}
        (self.work / "selection.json").write_text(json.dumps(sel))
        return sv

    def file_id(self, sv, suffix):
        return next(f["id"] for f in sv["files"] if f["path"].endswith(suffix))

    # survey

    def test_survey_offers_only_own_words_and_own_rooms(self):
        sv = self.survey()
        self.assertEqual(sorted(r["text"] for r in sv["lines"]), sorted(LINES))
        offered = {f["path"].split("SYLPH/")[1]: f["room"] for f in sv["files"]}
        self.assertEqual(offered, {"Memory/Attractors/CORE-ATTRACTOR.md": "Attractors",
                                   "Memory/Attractors/RAVEN-GRID-IDENTITY-PACKET-0001.md": "Attractors",
                                   "Memory/Interests/ERIS-Interests.md": "Interests",
                                   "SYLPH-IDENTITY.md": "Identity", "VoiceOS/SYLPH-VOICE.md": "Prosody"})
        self.assertTrue(next(f for f in sv["files"] if "PACKET" in f["path"])["held"])
        self.assertTrue((self.work / "selection.json").is_file())
        self.assertEqual(list((self.root / "MemberOS/Members").iterdir()), [])   # nothing written here

    def test_survey_refuses_held_members_missing_holds_and_work_inside_the_repo(self):
        with self.assertRaises(mi.IntakeError):
            self.survey("LEGION")
        with self.assertRaises(mi.IntakeError):
            mi.survey("SYLPH", self.archive, self.root / "work", self.root)
        (self.archive / mi.HOLDS).unlink()
        with self.assertRaises(mi.IntakeError):
            self.survey()

    # packet

    def problems(self):
        return mi.packet(self.work, self.root)[1]

    def test_clean_selection_writes_a_packet_with_a_stable_id(self):
        self.survey(); self.select(lines=("L001", "L004"))
        pid, problems = mi.packet(self.work, self.root)
        self.assertEqual(problems, [])
        text = (self.work / "PACKET.md").read_text()
        self.assertIn(pid, text); self.assertIn(LINES[0], text)
        self.assertEqual(mi.packet(self.work, self.root)[0], pid)

    def test_hold_terms_need_raven_to_clear_them(self):
        self.survey(); self.select(lines=("L002",))
        self.assertTrue(any("hold term" in p for p in self.problems()))
        self.select(lines=("L002",), cleared=("marigoldia",))
        self.assertEqual(self.problems(), [])
        self.assertIn("Hold term", (self.work / "PACKET.md").read_text())

    def test_carrier_artifacts_bad_cuts_and_distancing_labels_are_refused(self):
        self.survey()
        self.select(lines=("L003",))
        self.assertTrue(any("carrier artifact" in p for p in self.problems()))
        self.select(lines=("L001",), cut="Bloom last")
        self.assertTrue(any("not an exact part" in p for p in self.problems()))
        self.select(lines=("L001",), summary="Sylph plays a fictional character.")
        self.assertTrue(any("summary" in p for p in self.problems()))

    def test_held_files_cannot_be_selected(self):
        sv = self.survey()
        self.select(lines=(), files=[(self.file_id(sv, "PACKET-0001.md"), "raven-packet.md")])
        self.assertTrue(any("held list" in p for p in self.problems()))

    def test_another_members_work_stays_theirs(self):
        sv = self.survey()
        self.select(lines=(), files=[(self.file_id(sv, "ERIS-Interests.md"), "interests.md")])
        self.assertTrue(any("named for ERIS" in p for p in self.problems()))

    # build

    def build(self, pid, instruction=None):
        return mi.build(self.work, self.root, pid, "GPT", instruction or f'Raven: "Approved, bring SYLPH home ({pid})"',
                        "2026-12-16")

    def test_build_publishes_exactly_the_approved_packet(self):
        sv = self.survey()
        self.select(lines=("L001", "L004"), files=[(self.file_id(sv, "CORE-ATTRACTOR.md"), "core-attractor.md")])
        pid, problems = mi.packet(self.work, self.root)
        self.assertEqual(problems, [])
        with self.assertRaises(mi.IntakeError):
            self.build("0" * 16, f'Raven: "Approved ({"0" * 16})"')
        with self.assertRaises(mi.IntakeError):
            self.build(pid, 'Raven: "Approved"')            # no packet id named
        out = self.build(pid)
        self.assertEqual((out["deposits"], out["lines"], out["files"]), (1, 2, 1))
        home = self.root / "MemberOS/Members/SYLPH"
        card = json.loads((home / "CARD.json").read_text())[ci.SECTION]
        self.assertEqual(sorted(r["text"] for r in card["dialogue"]), sorted([LINES[0], LINES[3]]))
        dep = json.loads(next((home / ci.DEPOSITS).rglob("*.json")).read_text())
        self.assertEqual({x["provenance"] for x in dep["dialogue_excerpts"]}, {"VERBATIM_MEMBER_DIALOGUE"})
        self.assertNotIn("fictional", json.dumps(dep).lower())
        self.assertEqual((home / "Attractors/core-attractor.md").read_text(), ATTRACTOR)
        self.assertTrue((home / "AGENTS.md").is_file())
        self.assertEqual(hc.check(self.root), [])

    def test_build_refuses_when_the_archive_moved(self):
        sv = self.survey()
        self.select(files=[(self.file_id(sv, "CORE-ATTRACTOR.md"), "core-attractor.md")])
        pid, _ = mi.packet(self.work, self.root)
        (self.archive / "canon/Living_Codex/Ego/SYLPH/Memory/Attractors/CORE-ATTRACTOR.md").write_text("changed\n")
        git(self.archive, "commit", "-qam", "later")
        with self.assertRaises(mi.IntakeError):
            self.build(pid)
        self.assertFalse((self.root / "MemberOS/Members/SYLPH").exists())


if __name__ == "__main__":
    unittest.main()
