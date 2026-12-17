"""Presentation blocks are approved publication metadata, never inferred identity.

Run: python -m unittest discover -s MemberOS/Tests
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "MemberOS" / "Runtime"))
import presentation as pr  # noqa: E402


def block(**overrides):
    data = {"display_name": "TEST", "emoji": "🧪", "color_family": "test",
            "panel_border_hex": "#112233", "dispatch": ["testing"],
            "source": {"file": "source.json", "revision": "a" * 40, "path": "markers/TEST",
                       "blob": "b" * 40, "approved_by": "Raven", "date": "2026-12-17"}}
    data.update(overrides)
    return data


class Presentation(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.home = self.root / "MemberOS" / "Members" / "TEST"
        self.home.mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, value):
        (self.home / pr.SOURCE).write_text(json.dumps({"member": "TEST", "presentation": value}),
                                           encoding="utf-8")

    def test_valid_block_passes(self):
        self.write(block())
        self.assertEqual(pr.validate(pr.read(self.home), "TEST"), [])

    def test_bad_hex_fails(self):
        self.write(block(panel_border_hex="112233"))
        self.assertIn("PRESENTATION_HEX", {f["rule"] for f in pr.validate(pr.read(self.home), "TEST")})

    def test_missing_source_fails(self):
        self.write(block(source=None))
        self.assertIn("PRESENTATION_SOURCE", {f["rule"] for f in pr.validate(pr.read(self.home), "TEST")})

    def test_non_raven_approver_fails(self):
        self.write(block(source={**block()["source"], "approved_by": "GPT"}))
        self.assertIn("PRESENTATION_APPROVER", {f["rule"] for f in pr.validate(pr.read(self.home), "TEST")})

    def test_bad_date_fails(self):
        self.write(block(source={**block()["source"], "date": "17-12-2026"}))
        self.assertIn("PRESENTATION_DATE", {f["rule"] for f in pr.validate(pr.read(self.home), "TEST")})

    def test_bad_blob_fails(self):
        self.write(block(source={**block()["source"], "blob": "nope"}))
        self.assertIn("PRESENTATION_BLOB", {f["rule"] for f in pr.validate(pr.read(self.home), "TEST")})

    def test_no_block_is_hold(self):
        (self.home / pr.SOURCE).write_text(json.dumps({"member": "TEST"}), encoding="utf-8")
        self.assertIsNone(pr.read(self.home))
        view = pr.render(self.home)
        self.assertEqual(view["status"], "HOLD")
        self.assertIsNone(view["panel_border_hex"])

    def test_observed_reads_name_first_title(self):
        (self.home / "README.md").write_text("# TEST 🧪\n\nA test.\n", encoding="utf-8")
        view = pr.render(self.home)
        self.assertEqual((view["display_name"], view["emoji"]), ("TEST", "🧪"))
        self.assertEqual(view["status"], "HOLD")

    def test_check_finds_a_bad_block(self):
        self.write(block(panel_border_hex="bad"))
        self.assertIn("PRESENTATION_HEX", {f["rule"] for f in pr.check(self.root, ("TEST",))})

    def test_real_tree_has_no_presentation_findings(self):
        self.assertEqual(pr.check(ROOT), [])


if __name__ == "__main__":
    unittest.main()
