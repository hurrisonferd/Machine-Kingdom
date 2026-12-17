"""Packet profiles: full stays identical; smaller profiles stay subsets.

Run: python -m unittest discover -s MemberOS/Tests
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "MemberOS" / "Runtime"))
import member_packet as mp  # noqa: E402

MEMBERS = sorted(p.name for p in (ROOT / "MemberOS" / "Members").iterdir() if p.is_dir())


class Profiles(unittest.TestCase):
    def test_full_is_unchanged(self):
        for member in MEMBERS:
            self.assertEqual(mp.profile_packet(ROOT, member, "full"),
                             {"member": member, "characterization": mp.characterization(ROOT, member),
                              "private_continuity": "OFF"})

    def test_directory_has_no_prose(self):
        for member in MEMBERS:
            out = mp.profile_packet(ROOT, member, "directory")
            content = out["content"]
            self.assertNotIn("dialogue", content)
            self.assertNotIn("events", content)
            self.assertNotIn("characterization", out)
            self.assertGreater(content["items"], 0)
            self.assertIn(content["color_status"], ("APPROVED", "HOLD"))
            if content["color_status"] == "HOLD":
                self.assertIsNone(content["color"])

    def test_hot_and_warm_are_subsets_of_full(self):
        for member in MEMBERS:
            full = mp.packet(ROOT, member)["characterization"]
            full_dialogue = [r["text"] for r in full["dialogue"]]
            hot = mp.profile_packet(ROOT, member, "hot")["content"]
            warm = mp.profile_packet(ROOT, member, "warm")["content"]
            self.assertLessEqual(len(hot["dialogue"]), mp.HOT_DIALOGUE)
            self.assertLessEqual(len(warm["dialogue"]), mp.WARM_DIALOGUE)
            hot_texts = hot["dialogue"]
            warm_texts = [row["text"] for row in warm["dialogue"]]
            self.assertTrue(set(hot_texts) <= set(full_dialogue))
            self.assertTrue(set(warm_texts) <= set(full_dialogue))
            self.assertTrue(set(hot_texts) <= set(warm_texts))
            self.assertEqual(len(warm["events"]), len(full["history_events"]))

    def test_audit_is_evidence_only_by_default(self):
        out = mp.profile_packet(ROOT, "LILITH", "audit")
        self.assertNotIn("characterization", out)
        self.assertEqual(out["evidence"]["status"], "OWNER_APPROVED_HISTORY")
        self.assertTrue(out["evidence"]["rows"])
        self.assertTrue(all("item_sha256" in row for row in out["evidence"]["rows"]))

    def test_audit_can_include_content(self):
        out = mp.profile_packet(ROOT, "LILITH", "audit", with_content=True)
        self.assertIn("characterization", out)

    def test_profiles_are_deterministic(self):
        for profile in ("directory", "hot", "warm", "audit"):
            self.assertEqual(mp.profile_packet(ROOT, "KYU", profile),
                             mp.profile_packet(ROOT, "KYU", profile))

    def test_missing_home_is_typed(self):
        self.assertEqual(mp.profile_packet(ROOT, "ASTRIDHE", "directory")["state"], "NO_HOME")


if __name__ == "__main__":
    unittest.main()
