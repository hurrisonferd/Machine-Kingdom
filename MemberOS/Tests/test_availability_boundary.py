"""Availability is decided once, in members.resolve, and every packet profile inherits it.

Synthetic registries only. Run: python -m unittest discover -s MemberOS/Tests
"""
import contextlib
import io
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "MemberOS" / "Runtime"))
import member_packet as mp  # noqa: E402
import members  # noqa: E402
import presentation  # noqa: E402

HOMES = sorted(p.name for p in (ROOT / members.MEMBERS).iterdir() if p.is_dir())
VECTORS = json.loads((ROOT / "MemberOS/Tests/name_vectors.json").read_text(encoding="utf-8"))
ALIASES = {"J\u00d6RMUNGANDR": "JORM", "JORMUNGANDR": "JORM"}


class Base(unittest.TestCase):
    def kingdom(self, identities, aliases=None, homes=("KYU", "JORM")):
        root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, root, ignore_errors=True)
        for name in homes:
            shutil.copytree(ROOT / members.MEMBERS / name, root / members.MEMBERS / name)
        self.registry(root, identities, aliases)
        return root

    def registry(self, root, identities, aliases=None):
        (root / members.REGISTRY).write_text(
            json.dumps({"aliases": ALIASES if aliases is None else aliases, "identities": identities}), encoding="utf-8")

    def assertWithheld(self, root, name, member, state):
        for profile in mp.PROFILES:
            out = mp.profile_packet(root, name, profile, with_content=True)
            expected = {"member": member, "state": state, "private_continuity": "OFF"}
            if profile == "full":
                expected["characterization"] = {"status": state}
            else:
                expected["profile"] = profile
            self.assertEqual(out, expected, profile)
        self.assertEqual(mp.characterization(root, name), {"status": state})


class Availability(Base):
    def test_held_and_pending_members_are_withheld_from_every_profile(self):
        for state in ("HOLD", "PENDING_MIGRATION"):
            self.assertWithheld(self.kingdom({"KYU": {"state": state}}), "KYU", "KYU", state)

    def test_unrecognised_state_counts_as_hold(self):
        for entry in ({"state": "HELD"}, {"state": "AVAILABLE"}, {"state": None}, {}, "HOLD", None):
            self.assertWithheld(self.kingdom({"KYU": entry}), "KYU", "KYU", "HOLD")

    def test_hold_reaches_aliases_and_entries_filed_under_an_alias(self):
        for key in ("JORM", "JORMUNGANDR", "jo\u0308rmungandr"):
            root = self.kingdom({key: {"state": "HOLD"}})
            for name in ("JORM", "JORMUNGANDR", "JO\u0308RMUNGANDR"):
                self.assertWithheld(root, name, "JORM", "HOLD")

    def test_new_hold_applies_without_a_restart(self):
        root = self.kingdom({})
        self.assertIn("content", mp.profile_packet(root, "KYU", "hot"))
        self.registry(root, {"KYU": {"state": "HOLD"}})
        self.assertWithheld(root, "KYU", "KYU", "HOLD")

    def test_malformed_registry_stops_every_profile(self):
        root = self.kingdom({})
        for text in ("[]", "{}", "not json", '{"aliases": {}}', '{"aliases": {}, "identities": []}',
                     '{"aliases": {"O\\u0308": "KYU", "\\u00d6": "JORM"}, "identities": {}}'):
            (root / members.REGISTRY).write_text(text, encoding="utf-8")
            self.assertTrue(members.problems(root / members.REGISTRY, root))
            for profile in mp.PROFILES:
                with self.assertRaises(ValueError):
                    mp.profile_packet(root, "KYU", profile)

    def test_unknown_member_is_typed_in_every_profile(self):
        for profile in mp.PROFILES:
            out = mp.profile_packet(ROOT, "NOBODY", profile)
            self.assertEqual(out["state"], "UNKNOWN" if profile == "full" else "NO_HOME")
            self.assertNotIn("content", out)

    def test_revoked_item_leaves_every_profile(self):
        root = self.kingdom({})
        row = mp.characterization(root, "KYU")["dialogue"][-1]
        path = root / members.MEMBERS / "KYU" / "Approvals" / "OWNER-REVIEW.v2.json"
        ledger = json.loads(path.read_text(encoding="utf-8"))
        ledger.setdefault("revoked", []).append({"item_sha256": row["item_sha256"]})
        path.write_text(json.dumps(ledger), encoding="utf-8")
        for profile in mp.PROFILES:
            out = json.dumps(mp.profile_packet(root, "KYU", profile, with_content=True), ensure_ascii=False)
            self.assertNotIn(row["item_sha256"], out, profile)
            self.assertNotIn(json.dumps(row["text"], ensure_ascii=False), out, profile)

    def test_presentation_show_refuses_a_held_member(self):
        root = self.kingdom({"KYU": {"state": "HOLD"}})
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(presentation.main(["show", "KYU", "--root", str(root)]), 1)
        self.assertNotIn("#FF3AA8", out.getvalue())


class Names(unittest.TestCase):
    def test_shared_vectors(self):
        for row in VECTORS["available"]:
            found = members.resolve(row["input"])
            self.assertEqual((found["member"], found["state"]), (row["member"], "AVAILABLE"), ascii(row["input"]))
        for name in VECTORS["unknown"]:
            self.assertEqual(members.resolve(name)["state"], "UNKNOWN", name)
        for name in VECTORS["invalid"]:
            with self.assertRaises(ValueError, msg=ascii(name)):
                members.resolve(name)

    def test_every_home_resolves_to_itself(self):
        for name in HOMES:
            for spelling in (name, name.lower(), f" {name} "):
                self.assertEqual(members.resolve(spelling)["home"], members.home(ROOT, name))


class Presentation(Base):
    def test_every_approved_block_reaches_directory_and_hot(self):
        for name in HOMES:
            block = presentation.read(members.home(ROOT, name))
            for profile in ("directory", "hot", "warm"):
                content = mp.profile_packet(ROOT, name, profile)["content"]
                self.assertEqual((content["symbol"], content["color"], content["color_family"], content["color_status"]),
                                 (block["emoji"], block["panel_border_hex"], block["color_family"], "APPROVED"), name)

    def test_unapproved_block_falls_back_to_hold(self):
        root = self.kingdom({})
        path = root / members.MEMBERS / "KYU" / presentation.SOURCE
        doc = json.loads(path.read_text(encoding="utf-8"))
        doc["presentation"]["source"]["approved_by"] = "someone else"
        path.write_text(json.dumps(doc), encoding="utf-8")
        content = mp.profile_packet(root, "KYU", "directory")["content"]
        self.assertEqual((content["color"], content["color_status"], content["symbol_source"]), (None, "HOLD", "README.md"))


if __name__ == "__main__":
    unittest.main()
