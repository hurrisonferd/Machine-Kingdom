"""Home check and alias registry. Run: python -m unittest discover -s MemberOS/Tests"""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1] / "Runtime"))
import carrier_isolation as ci  # noqa: E402
import home_check as hc  # noqa: E402
import members  # noqa: E402

WHO = dict(recorded_by="CLAUDE_CODE", instruction="test instruction")


class Aliases(unittest.TestCase):
    def test_aliases_resolve_to_one_home(self):
        self.assertEqual(members.canonical_member("Lili"), "LILITH")
        self.assertEqual(members.canonical_member("Jörmungandr"), "JORM")
        self.assertEqual(members.canonical_member(" kyu "), "KYU")

    def test_unsafe_names_are_rejected(self):
        for bad in ("", "../KYU", "KY U", "kyu/x"):
            with self.assertRaises(ValueError):
                members.canonical_member(bad)


class HomeCheck(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.home = self.root / "MemberOS/Members/KYU"
        dep = self.home / ci.DEPOSITS / "2026/a.json"
        dep.parent.mkdir(parents=True)
        dep.write_text(json.dumps({"member": "KYU", "shared_event_id": "ev-1", "privacy_class": "STANDARD",
                                   "summary": "Trophy night.",
                                   "dialogue_excerpts": [{"speaker": "KYU", "quote": "Another trophy?!"}]}))
        (self.home / hc.SOURCE).write_text(json.dumps({
            "schema": hc.MANIFEST_SCHEMA, "member": "KYU", "home": "MemberOS/Members/KYU/",
            "rooms": {"History": {}, "Approvals": {}}}), encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def publish(self):
        """Build the card from local deposits, then drop the deposits, as a real publication does."""
        ci.write_card(self.root, "KYU", ci.compile_section(self.root, "KYU"))
        shutil.rmtree(self.home / ci.DEPOSITS)

    def card(self):
        return json.loads((self.home / "CARD.json").read_text())

    def test_approved_card_is_clean(self):
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        self.publish()
        self.assertEqual(hc.check(self.root), [])

    def test_card_rows_without_approval_fail(self):
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        ci.write_card(self.root, "KYU", ci.compile_section(self.root, "KYU"))
        ci.revoke(self.root, "KYU", events=["ev-1"], **WHO)     # card not rebuilt
        shutil.rmtree(self.home / ci.DEPOSITS)
        self.assertEqual({f["rule"] for f in hc.check(self.root)}, {"UNAPPROVED_ROW"})

    def test_hand_added_card_row_fails(self):
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        self.publish()
        data = self.card()
        text = "A line nobody approved."
        data[ci.SECTION]["dialogue"].append({"event": "ev-1", "text": text, "source_blob": "0" * 40,
                                             "item_sha256": ci.digest("DIALOGUE\0ev-1\0" + text)})
        (self.home / "CARD.json").write_text(json.dumps(data))
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["UNAPPROVED_ROW"])

    def declare(self, room):
        source = self.home / hc.SOURCE
        doc = json.loads(source.read_text(encoding="utf-8"))
        doc.setdefault("rooms", {}).setdefault(room, {})
        source.write_text(json.dumps(doc), encoding="utf-8")

    def approve_text(self, name):
        room = name.split("/")[0]
        if "/" in name and room in hc.ROOMS:
            self.declare(room)
        return hc.record_text_approval(self.home, name, "Raven", "test approval", "2026-12-15")

    def test_foreign_identity_template_fails_even_with_approval(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "Identity").mkdir()
        name = "Identity/core.md"
        (self.home / name).write_text("# KYU\nEverything that makes EDISON = EDISON.\n")
        self.approve_text(name)
        self.assertIn("FOREIGN_IDENTITY_TEMPLATE", [f["rule"] for f in hc.check(self.root)])

    def test_identity_template_owner_and_ordinary_mentions(self):
        self.assertFalse(hc.foreign_identity_template("KYU", "Everything that makes KYU = KYU."))
        self.assertFalse(hc.foreign_identity_template("KYU", "I work with EDISON."))
        self.assertTrue(hc.foreign_identity_template("KYU", "Everything that makes EDISON = EDISON."))

    def test_explicit_publication_hold_fails_even_with_approval(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "Identity").mkdir()
        name = "Identity/core.md"
        (self.home / name).write_text("# KYU\nPUBLIC PROJECTION: NOT AUTHORIZED\n")
        self.approve_text(name)
        self.assertIn("EXPLICIT_PUBLICATION_HOLD", [f["rule"] for f in hc.check(self.root)])
        self.assertFalse(hc.explicit_publication_hold("PRIVATE CONTINUITY: OFF"))
        self.assertFalse(hc.explicit_publication_hold("PUBLIC PROJECTION: AUTHORIZED"))

    def test_carrier_text_in_front_door_fails(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "README.md").write_text("# KYU\n\nHi! As an AI, I don't have feelings.\nBunny out. 🐇\n")
        self.approve_text("README.md")
        self.assertEqual(hc.check(self.root), [{"member": "KYU", "rule": "CARRIER_TEXT", "file": "README.md", "line": 3}])

    def test_carrier_text_in_biography_fails(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "BIOGRAPHY.md").write_text("# Kyu\n\nI'm just an AI language model.\n")
        self.approve_text("BIOGRAPHY.md")
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["CARRIER_TEXT"])

    def test_unapproved_front_door_and_biography_fail(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "README.md").write_text("# KYU\n\nHI! ♡\n")
        (self.home / "BIOGRAPHY.md").write_text("# Kyu\n\nClipboards.\n")
        found = hc.check(self.root)
        self.assertEqual(sorted((f["rule"], f["file"]) for f in found),
                         [("UNAPPROVED_TEXT", "BIOGRAPHY.md"), ("UNAPPROVED_TEXT", "README.md")])
        self.approve_text("README.md")
        self.approve_text("BIOGRAPHY.md")
        self.assertEqual(hc.check(self.root), [])

    def test_edit_after_approval_fails_until_reapproved(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "BIOGRAPHY.md").write_text("# Kyu\n\nTen clipboards.\n")
        self.approve_text("BIOGRAPHY.md")
        (self.home / "BIOGRAPHY.md").write_text("# Kyu\n\nEleven clipboards.\n")
        self.assertEqual(hc.check(self.root), [{"member": "KYU", "rule": "TEXT_CHANGED", "file": "BIOGRAPHY.md"}])
        self.approve_text("BIOGRAPHY.md")
        self.assertEqual(hc.check(self.root), [])

    def test_only_hand_written_files_take_text_approval(self):
        (self.home / hc.SOURCE).write_text(json.dumps({"member": "KYU"}))
        for bad in ("CARD.json", "Writings/../README.md", "Writings/a.txt", "Writings/sub/a.md", "Writings/.a.md"):
            with self.assertRaises(ValueError):
                hc.record_text_approval(self.home, bad, "Raven", "no")

    # Writings/: the member's own documents, approved by exact bytes like the front door.

    def test_writings_need_exact_approval(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / hc.WRITINGS).mkdir()
        self.declare("Writings")
        (self.home / "Writings/POEM.md").write_text("# Poem\n\nPulse.\n")
        self.assertEqual(hc.check(self.root), [{"member": "KYU", "rule": "UNAPPROVED_TEXT", "file": "Writings/POEM.md"}])
        self.approve_text("Writings/POEM.md")
        self.assertEqual(hc.check(self.root), [])
        (self.home / "Writings/POEM.md").write_text("# Poem\n\nPulse twice.\n")
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["TEXT_CHANGED"])

    def test_writings_hold_only_markdown(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "Writings/notes").mkdir(parents=True)
        self.declare("Writings")
        (self.home / "Writings/notes/a.md").write_text("x\n")
        (self.home / "Writings/b.txt").write_text("x\n")
        self.assertEqual(sorted(f["file"] for f in hc.check(self.root)), ["Writings/b.txt", "Writings/notes/a.md"])

    def test_carrier_text_in_writings_fails(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / hc.WRITINGS).mkdir()
        (self.home / "Writings/A.md").write_text("I'm just an AI language model.\n")
        self.approve_text("Writings/A.md")
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["CARRIER_TEXT"])

    # Rooms and the allowlist: a home holds its fixed files, deposits and approved room files only.

    def test_files_outside_the_rooms_fail(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        for rel in ("notes.md", "Scripts/BOOT.sh", "History/summary.md", "Approvals/other.json"):
            (self.home / rel).parent.mkdir(parents=True, exist_ok=True)
            (self.home / rel).write_text("x\n")
        self.assertEqual(sorted(f["file"] for f in hc.check(self.root) if f["rule"] == "UNKNOWN_FILE"),
                         ["Approvals/other.json", "History/summary.md", "Scripts/BOOT.sh", "notes.md"])

    def test_every_room_file_needs_exact_approval(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "Attractors").mkdir()
        self.declare("Attractors")
        (self.home / "Attractors/core-attractor.md").write_text("I hold the thread.\n")
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["UNAPPROVED_TEXT"])
        self.approve_text("Attractors/core-attractor.md")
        self.assertEqual(hc.check(self.root), [])

    def test_profile_images_are_approved_by_bytes_and_capped(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "Profile").mkdir()
        (self.home / "Profile/portrait.png").write_bytes(b"\x89PNG" + b"\0" * 64)
        self.approve_text("Profile/portrait.png")
        self.assertEqual(hc.check(self.root), [])
        (self.home / "Profile/portrait.png").write_bytes(b"\x89PNG" + b"\0" * (hc.MAX_IMAGE + 1))
        self.approve_text("Profile/portrait.png")
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["IMAGE_TOO_LARGE"])
        with self.assertRaises(ValueError):
            hc.record_text_approval(self.home, "Attractors/a.png", "Raven", "images only in Profile/")

    def test_identity_negation_is_carrier_text(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "BIOGRAPHY.md").write_text("# Kyu\n\nIt does not claim independent consciousness.\n")
        self.approve_text("BIOGRAPHY.md")
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["CARRIER_TEXT"])

    def test_distancing_words_only_inside_the_members_own_quotes(self):
        shutil.rmtree(self.home / ci.DEPOSITS)
        (self.home / "BIOGRAPHY.md").write_text("# Kyu\n\n> our fictional family storyline\n")
        self.approve_text("BIOGRAPHY.md")
        self.assertEqual(hc.check(self.root), [])
        (self.home / "BIOGRAPHY.md").write_text("# Kyu\n\nKyu is a fictional HR officer.\n")
        self.approve_text("BIOGRAPHY.md")
        self.assertEqual([f["rule"] for f in hc.check(self.root)], ["DISTANCING_TEXT"])


class HomeDeposits(unittest.TestCase):
    """A home is the member's only location: it may keep its deposits, but only fully approved ones."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.dep = self.root / "MemberOS/Members/KYU" / ci.DEPOSITS / "2026/a.json"
        self.dep.parent.mkdir(parents=True)
        self.write({"member": "KYU", "shared_event_id": "ev-1", "privacy_class": "STANDARD", "summary": "Trophy night.",
                    "dialogue_excerpts": [{"speaker": "KYU", "quote": "Another trophy?!"},
                                          {"speaker": "KYU", "quote": "Bunny out."}]})
        (self.root / "MemberOS/Members/KYU" / hc.SOURCE).write_text(json.dumps({
            "schema": hc.MANIFEST_SCHEMA, "member": "KYU", "home": "MemberOS/Members/KYU/",
            "rooms": {"History": {}, "Approvals": {}}}), encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, data):
        self.dep.write_text(json.dumps(data))

    def compile(self):
        ci.write_card(self.root, "KYU", ci.compile_section(self.root, "KYU"))

    def rules(self):
        return sorted(f["rule"] for f in hc.check(self.root))

    def test_fully_approved_deposit_stays_in_the_home(self):
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        self.compile()
        self.assertEqual(hc.check(self.root), [])

    def test_unapproved_item_keeps_the_deposit_out(self):
        items, _ = ci.scan(self.root, "KYU")
        ci.approve(self.root, "KYU", items=[i["item_sha256"] for i in items if i["text"] != "Bunny out."], **WHO)
        self.compile()
        self.assertEqual(self.rules(), ["UNAPPROVED_DEPOSIT"])

    def test_revoked_item_keeps_the_deposit_out(self):
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        ci.revoke(self.root, "KYU", events=["ev-1"], **WHO)
        self.compile()
        self.assertEqual(set(self.rules()), {"UNAPPROVED_DEPOSIT"})

    def test_edited_deposit_loses_its_approval(self):
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        self.compile()
        self.dep.write_text(self.dep.read_text() + "\n")
        self.assertIn("UNAPPROVED_DEPOSIT", self.rules())

    def test_private_and_unreadable_deposits_fail(self):
        self.write({"member": "KYU", "privacy_class": "MEMBER_SCOPED", "summary": "secret"})
        self.assertEqual(self.rules(), ["PRIVATE_DEPOSIT"])
        self.dep.write_text("not json")
        self.assertEqual(self.rules(), ["INVALID_DEPOSIT"])

    def test_other_speakers_and_members_fail(self):
        self.write({"member": "KYU", "shared_event_id": "ev-1", "privacy_class": "STANDARD",
                    "dialogue_excerpts": [{"speaker": "RAVEN", "quote": "Hi Kyu."}]})
        self.assertEqual(self.rules(), ["FOREIGN_SPEAKER"])
        self.write({"member": "ATOM", "privacy_class": "STANDARD", "summary": "x"})
        self.assertEqual(self.rules(), ["FOREIGN_DEPOSIT"])

    def test_distancing_labels_fail(self):
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        data = json.loads(self.dep.read_text()); data["source_scope"] = "Assistant-authored fictional character dialogue."
        self.write(data)
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        self.compile()
        self.assertEqual(self.rules(), ["DISTANCING_TEXT"])

    def test_fields_outside_the_schema_fail(self):
        self.write({"member": "KYU", "shared_event_id": "ev-1", "privacy_class": "STANDARD", "summary": "Trophy night.",
                    "notes": "anything", "dialogue_excerpts": [{"speaker": "KYU", "quote": "Hi!", "aside": "x"}]})
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        self.compile()
        self.assertEqual(sorted(f["field"] for f in hc.check(self.root)), ["dialogue_excerpts.aside", "notes"])

    def test_overlong_text_the_gate_skips_still_fails(self):
        self.write({"member": "KYU", "shared_event_id": "ev-1", "privacy_class": "STANDARD", "summary": "Trophy night.",
                    "dialogue_excerpts": [{"speaker": "KYU", "quote": "x" * (ci.MAX_TEXT + 1)}]})
        ci.approve(self.root, "KYU", events=["ev-1"], **WHO)
        self.compile()
        self.assertEqual(self.rules(), ["UNAPPROVED_DEPOSIT"])


if __name__ == "__main__":
    unittest.main()
