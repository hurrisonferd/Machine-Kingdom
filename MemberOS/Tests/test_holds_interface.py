"""The private holds file is a hard gate, not advice.

Run: python -m unittest discover -s MemberOS/Tests
"""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "MemberOS" / "Runtime"))
import member_intake as mi  # noqa: E402


class Holds(unittest.TestCase):
    def archive(self, data):
        base = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: shutil.rmtree(base, ignore_errors=True))
        path = base / mi.HOLDS
        path.parent.mkdir(parents=True)
        path.write_text(json.dumps(data), encoding="utf-8")
        return base

    def test_missing_holds_file_refuses(self):
        with self.assertRaises(mi.IntakeError):
            mi.load_holds(Path(tempfile.mkdtemp()))

    def test_empty_terms_refuses(self):
        with self.assertRaises(mi.IntakeError):
            mi.load_holds(self.archive({"terms": []}))

    def test_terms_match_whole_words_only(self):
        holds = {"terms": [{"term": "orchid"}, "harbor"]}
        self.assertEqual(mi.hold_hits("The ORCHID opened.", holds), ["orchid"])
        self.assertEqual(mi.hold_hits("orchids are not a match", holds), [])
        self.assertEqual(mi.hold_hits("harbor lights", holds), ["harbor"])

    def test_held_file_globs_match_name_or_path(self):
        holds = {"held_files": ["*.private.md", "**/sealed/*"]}
        self.assertTrue(mi.held_file("Profile/x.private.md", holds))
        self.assertTrue(mi.held_file("Memory/sealed/a.md", holds))
        self.assertFalse(mi.held_file("Profile/x.md", holds))

    def test_held_member_is_refused(self):
        with self.assertRaises(mi.IntakeError):
            mi.refuse_held("SOMEONE", {"held_members": {"SOMEONE": "private reason"}})

    def test_unheld_member_passes(self):
        mi.refuse_held("SOMEONE", {"held_members": {}})


if __name__ == "__main__":
    unittest.main()
