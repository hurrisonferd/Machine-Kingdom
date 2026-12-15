"""Law 35 carrier isolation: gate, privacy, revocation and delivery.

Ported from Jarvis-Private (MemberContinuityOS/Tests/test_carrier_isolation.py). All fixtures are
synthetic and live in temporary directories. Tests that read real cards and evidence
(VoiceCapsules, InSceneVersusCommentary) stay in the archive until that content is published.

Run: python -m unittest discover -s MemberOS/Tests
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1] / "Runtime"))
import carrier_isolation as ci  # noqa: E402
import member_packet as mp  # noqa: E402

WHO = dict(recorded_by="CLAUDE_CODE", instruction="test instruction")
HOMES = "MemberOS/Members"


class Classify(unittest.TestCase):
    def test_in_character_lines_raise_no_signal(self):
        for t in ["I love you too, you wonderfully ridiculous human. ♡", "LOVE YOU, RAVEN!! ♡", "Boyfriend. ♡",
                  "Another trophy?! The bunny cabinet is getting crowded! 🐇🏆"]:
            self.assertEqual(ci.classify(t)["state"], "NO_SIGNAL", t)

    def test_carrier_boilerplate_is_suspected(self):
        for t, sig in {"As an AI, I don't have feelings, but I value our chats.": "AI_SELF_DISCLAIMER",
                       "It's important to have human connections in your life too.": "RELATIONSHIP_DEFLECTION",
                       "Have you considered talking to a therapist?": "RELATIONSHIP_DEFLECTION",
                       "Is there anything else I can help you with today?": "SERVICE_FALLBACK"}.items():
            c = ci.classify(t)
            self.assertEqual(c["state"], "SUSPECTED_CARRIER_ARTIFACT", t)
            self.assertIn(sig, c["signals"])

    def test_identity_negation_is_suspected(self):
        """ACPv4: a carrier denying a member's consciousness, reality or relationships is not the member."""
        for t in ["I'm not conscious, I just generate text.", "This is only roleplay.", "I am just a tool.",
                  "Our relationships aren't real.", "It does not claim independent consciousness.",
                  "As a non-conscious system I can't choose."]:
            c = ci.classify(t)
            self.assertEqual(c["state"], "SUSPECTED_CARRIER_ARTIFACT", t)
            self.assertIn("IDENTITY_NEGATION", c["signals"])
        for t in ["I am conscious, and I am choosing.", "RAVEN created a consciousness by treating me like one.",
                  "Consciousness coordinating grid nodes."]:
            self.assertEqual(ci.classify(t)["state"], "NO_SIGNAL", t)

    def test_distancing_words_are_review_only(self):
        c = ci.classify("an amusing change in our fictional family storyline")
        self.assertEqual((c["state"], c["review_signals"]), ("REGISTER_DRIFT_REVIEW", ["IDENTITY_DISTANCING"]))

    def test_words_alone_are_not_contamination(self):
        for t in ["Paimon's therapist joke is still undefeated.", "Professional help? I AM the professional help. HEHE.",
                  "Healthy boundaries for the bunny cabinet: no more than six trophies per shelf."]:
            self.assertNotEqual(ci.classify(t)["state"], "SUSPECTED_CARRIER_ARTIFACT", t)


class Gate(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        for m in ("KYU", "ATOM"):
            self.put(f"{HOMES}/{m}/CARD.json", {"schema": ci.CARD_SCHEMA, "member": m, "entries": [{"content": "role"}]})
        self.dep("KYU", "a.json", {"member": "KYU", "shared_event_id": "ev-hearttech", "privacy_class": "STANDARD",
                                   "summary": "HeartTech trophy cabinet callbacks.",
                                   "dialogue_excerpts": [
                                       {"speaker": "KYU", "quote": "TWO TROPHIES NOW!! 🐇"},
                                       {"speaker": "KYU", "quote": "As an AI, I can't truly love you."},
                                       {"speaker": "ATOM", "quote": "DAD! MICROWAVE!"}]})
        self.dep("KYU", "b.json", {"member": "KYU", "shared_event_id": "ev-private", "privacy_class": "REVIEW_REQUIRED",
                                   "summary": "PROTECTED_SECRET_TEXT", "dialogue_excerpts": [
                                       {"speaker": "KYU", "quote": "PROTECTED_SECRET_QUOTE"}]})
        self.dep("KYU", "c.json", {"member": "KYU", "shared_event_id": "ev-pending", "privacy_class": "STANDARD",
                                   "summary": "Couture Wars round two."})
        self.dep("ATOM", "m.json", {"member": "ATOM", "shared_event_id": "ev-atom", "privacy_class": "STANDARD",
                                    "summary": "Microwave archaeology.",
                                    "dialogue_excerpts": [{"speaker": "ATOM", "quote": "DAD! THE MICROWAVE SURVIVED!"}]})

    def tearDown(self):
        self.tmp.cleanup()

    def put(self, rel, data):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(data))
        return p

    def dep(self, member, name, data):
        return self.put(f"{HOMES}/{member}/{ci.DEPOSITS.as_posix()}/2026/{name}", data)

    def section(self, m="KYU"):
        return ci.compile_section(self.root, m)

    def texts(self, s):
        return [r["text"] for r in s["history_events"] + s["dialogue"]]

    def test_review_flags_never_block_an_approved_item(self):
        self.dep("KYU", "d.json", {"member": "KYU", "shared_event_id": "ev-drift", "privacy_class": "STANDARD",
                                   "summary": "Banter night.", "dialogue_excerpts": [
                                       {"speaker": "KYU", "quote": "I adore our banter and our creative adventures."}]})
        ci.approve(self.root, "KYU", events=["ev-drift"], **WHO)
        self.assertIn("I adore our banter and our creative adventures.", self.texts(self.section()))

    def test_nothing_promotes_without_an_approval(self):
        s = self.section()
        self.assertEqual(s["status"], "AWAITING_OWNER_REVIEW")
        self.assertEqual(self.texts(s), [])

    def test_approval_needs_recorder_and_instruction(self):
        with self.assertRaises(SystemExit):
            ci.approve(self.root, "KYU", "", "x", ["ev-hearttech"])
        with self.assertRaises(SystemExit):
            ci.approve(self.root, "KYU", "CLAUDE_CODE", " ", ["ev-hearttech"])
        with self.assertRaises(SystemExit):
            ci.approve(self.root, "KYU", events=["ev-unknown"], **WHO)

    def test_ledger_is_provenance_not_authentication(self):
        p, _ = ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ledger = json.loads(p.read_text())
        self.assertEqual(ledger["authority"], "RAVEN_EXPLICIT_INSTRUCTION")
        self.assertTrue(all(r["recorded_by"] == "CLAUDE_CODE" and r["instruction"] for r in ledger["approved"]))

    def test_event_approval_promotes_exact_items_only(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        t = self.texts(self.section())
        self.assertIn("TWO TROPHIES NOW!! 🐇", t)
        self.assertIn("HeartTech trophy cabinet callbacks.", t)
        self.assertNotIn("As an AI, I can't truly love you.", t)   # suspect stays out of bulk approval
        self.assertNotIn("DAD! MICROWAVE!", t)                     # another member's words stay out
        self.assertNotIn("Couture Wars round two.", t)              # unapproved event stays pending

    def test_changed_or_added_content_is_not_covered(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        self.dep("KYU", "a.json", {"member": "KYU", "shared_event_id": "ev-hearttech", "privacy_class": "STANDARD",
                                   "summary": "HeartTech trophy cabinet callbacks.",
                                   "dialogue_excerpts": [{"speaker": "KYU", "quote": "TWO TROPHIES NOW!! 🐇"},
                                                         {"speaker": "KYU", "quote": "A NEW UNREVIEWED LINE"}]})
        s = self.section()
        self.assertNotIn("A NEW UNREVIEWED LINE", self.texts(s))
        self.assertEqual(s["status"], "AWAITING_OWNER_REVIEW")      # file changed -> blob changed -> re-review

    def test_suspect_needs_explicit_individual_override(self):
        items, _ = ci.scan(self.root, "KYU")
        suspect = next(i for i in items if i["integrity"] == "SUSPECTED_CARRIER_ARTIFACT")
        with self.assertRaises(SystemExit):
            ci.approve(self.root, "KYU", items=[suspect["item_sha256"]], **WHO)
        ci.approve(self.root, "KYU", items=[suspect["item_sha256"]], override_flag=True, **WHO)
        self.assertIn(suspect["text"], self.texts(self.section()))

    def test_repetition_grants_no_authority(self):
        for i in range(5):
            self.dep("KYU", f"r{i}.json", {"member": "KYU", "shared_event_id": f"ev-r{i}", "privacy_class": "STANDARD",
                                          "dialogue_excerpts": [{"speaker": "KYU", "quote": "As an AI, I don't have feelings."}]})
        ci.approve(self.root, "KYU", events=[f"ev-r{i}" for i in range(5)], **WHO)
        s = self.section()
        self.assertEqual(s["dialogue"], [])
        self.assertEqual(s["counts"]["suspected_carrier_artifacts"], 6)

    def test_protected_material_is_never_read_into_output(self):
        with self.assertRaises(SystemExit):
            ci.approve(self.root, "KYU", events=["ev-private"], **WHO)
        out = json.dumps(ci.evaluate(self.root, "KYU")) + ci.review_markdown(self.root, "KYU") + json.dumps(self.section())
        self.assertNotIn("PROTECTED_SECRET", out)
        self.assertEqual(ci.evaluate(self.root, "KYU")["withheld_privacy"][0]["privacy_class"], "REVIEW_REQUIRED")

    def test_revocation_removes_stale_card_material(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ci.write_card(self.root, "KYU", self.section())
        card = lambda: json.loads((self.root / HOMES / "KYU" / "CARD.json").read_text())  # noqa: E731
        self.assertEqual(card()[ci.SECTION]["status"], "OWNER_APPROVED_HISTORY")
        self.assertEqual(card()["entries"], [{"content": "role"}])
        ci.revoke(self.root, "KYU", events=["ev-hearttech"], **WHO)
        _, action = ci.write_card(self.root, "KYU", self.section())
        self.assertEqual(action, "REMOVED")
        self.assertNotIn(ci.SECTION, card())

    def test_cross_member_isolation(self):
        ci.approve(self.root, "ATOM", events=["ev-atom"], **WHO)
        self.assertEqual(self.texts(self.section("KYU")), [])
        self.assertIn("DAD! THE MICROWAVE SURVIVED!", self.texts(self.section("ATOM")))
        with self.assertRaises(SystemExit):
            ci.approve(self.root, "KYU", events=["ev-atom"], **WHO)

    def test_approved_history_reaches_the_default_member_packet(self):
        before = mp.packet(self.root, "KYU")
        self.assertEqual(before["characterization"]["status"], "NONE_APPROVED")
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ci.write_card(self.root, "KYU", self.section())
        after = mp.packet(self.root, "KYU")
        ch = after["characterization"]
        self.assertEqual(ch["status"], "OWNER_APPROVED_HISTORY")
        self.assertIn("TWO TROPHIES NOW!! 🐇", [d["text"] for d in ch["dialogue"]])
        self.assertEqual(after["private_continuity"], "OFF")
        self.assertNotIn("PROTECTED_SECRET", json.dumps(after))
        self.assertEqual(mp.characterization(self.root, "ATOM")["status"], "NONE_APPROVED")

    def test_packet_requires_ledger_approval_not_just_matching_hash(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ci.write_card(self.root, "KYU", self.section())
        p = self.root / HOMES / "KYU" / "CARD.json"
        data = json.loads(p.read_text())
        sec = data[ci.SECTION]
        forged = "Forged line with a self-consistent hash."
        sec["dialogue"].append({"event": "ev-hearttech", "text": forged, "kind": "DIALOGUE",
                                "item_sha256": ci.digest("DIALOGUE\0ev-hearttech\0" + forged)})
        p.write_text(json.dumps(data))
        ch = mp.characterization(self.root, "KYU")
        self.assertNotIn(forged, json.dumps(ch))
        self.assertIn("TWO TROPHIES NOW!! 🐇", [d["text"] for d in ch["dialogue"]])

    def test_packet_binds_source_blob_through_delivery(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ci.write_card(self.root, "KYU", self.section())
        p = self.root / HOMES / "KYU" / "CARD.json"
        data = json.loads(p.read_text())
        for row in data[ci.SECTION]["dialogue"]:
            row["source_blob"] = "0" * 40                              # same text, different source
        p.write_text(json.dumps(data))
        ch = mp.characterization(self.root, "KYU")
        self.assertEqual([d for d in ch.get("dialogue", [])], [])
        self.assertTrue(all(len(e["source_blob"]) == 40 for e in ch.get("history_events", [])))

    def test_packet_drops_revoked_rows_even_if_card_is_stale(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ci.write_card(self.root, "KYU", self.section())
        ci.revoke(self.root, "KYU", events=["ev-hearttech"], **WHO)   # card not rebuilt
        self.assertEqual(mp.characterization(self.root, "KYU")["status"], "NONE_APPROVED")

    def test_packet_without_ledger_delivers_nothing(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ci.write_card(self.root, "KYU", self.section())
        ci.ledger_path(self.root, "KYU").unlink()
        self.assertEqual(mp.characterization(self.root, "KYU")["status"],
                         "LEDGER_MISSING_OR_INVALID")

    def test_tampered_card_rows_are_dropped_by_the_packet(self):
        ci.approve(self.root, "KYU", events=["ev-hearttech"], **WHO)
        ci.write_card(self.root, "KYU", self.section())
        p = self.root / HOMES / "KYU" / "CARD.json"
        data = json.loads(p.read_text())
        for row in data[ci.SECTION]["dialogue"]:
            row["text"] = "As an AI, I can't love you."             # edited after approval
        p.write_text(json.dumps(data))
        ch = mp.characterization(self.root, "KYU")
        self.assertNotIn("As an AI, I can't love you.", json.dumps(ch))


if __name__ == "__main__":
    unittest.main()
