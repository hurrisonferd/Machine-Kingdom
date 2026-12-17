"""CANONICAL-SOURCE.json must match the home it describes.

Run: python -m unittest discover -s MemberOS/Tests
"""
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "MemberOS" / "Runtime"))
import home_check as hc  # noqa: E402


class Manifest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name) / "MemberOS" / "Members" / "TEST"
        self.home.mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, **overrides):
        data = {"schema": hc.MANIFEST_SCHEMA, "member": "TEST", "home": "MemberOS/Members/TEST/",
                "rooms": {"History": {}, "Approvals": {}}}
        data.update(overrides)
        (self.home / "CANONICAL-SOURCE.json").write_text(json.dumps(data), encoding="utf-8")

    def rules(self):
        return {f["rule"] for f in hc.check_manifest(self.home)}

    def test_valid_manifest(self):
        self.write(rooms={"History": {}, "Approvals": {}, "Writings": {}})
        (self.home / "Writings").mkdir()
        (self.home / "Writings" / "x.md").write_text("x", encoding="utf-8")
        self.assertEqual(hc.check_manifest(self.home), [])

    def test_listed_room_file_hash_matches(self):
        self.write(rooms={"History": {}, "Approvals": {}, "Writings": {}})
        (self.home / "Writings").mkdir()
        (self.home / "Writings" / "x.md").write_text("x", encoding="utf-8")
        self.write(rooms={"History": {}, "Approvals": {}, "Writings": {}},
                   room_files=[{"file": "Writings/x.md", "sha256": hashlib.sha256(b"x").hexdigest()}])
        self.assertEqual(hc.check_manifest(self.home), [])

    def test_listed_room_file_hash_mismatch(self):
        self.write(rooms={"History": {}, "Approvals": {}, "Writings": {}})
        (self.home / "Writings").mkdir()
        (self.home / "Writings" / "x.md").write_text("x", encoding="utf-8")
        self.write(rooms={"History": {}, "Approvals": {}, "Writings": {}},
                   room_files=[{"file": "Writings/x.md", "sha256": "0" * 64}])
        self.assertIn("MANIFEST_ROOM_FILE_CHANGED", self.rules())

    def test_wrong_schema(self):
        self.write(schema="memberos.canonical-source.v0")
        self.assertIn("MANIFEST_SCHEMA", self.rules())

    def test_wrong_member(self):
        self.write(member="OTHER")
        self.assertIn("MANIFEST_MEMBER", self.rules())

    def test_wrong_home(self):
        self.write(home="MemberOS/Members/OTHER/")
        self.assertIn("MANIFEST_HOME", self.rules())

    def test_declared_room_missing(self):
        self.write(rooms={"History": {}, "Approvals": {}, "Writings": {}})
        self.assertIn("MANIFEST_ROOM_MISSING", self.rules())

    def test_declared_room_empty(self):
        self.write(rooms={"History": {}, "Approvals": {}, "Writings": {}})
        (self.home / "Writings").mkdir()
        self.assertIn("MANIFEST_ROOM_EMPTY", self.rules())

    def test_actual_room_undeclared(self):
        self.write()
        (self.home / "Writings").mkdir()
        (self.home / "Writings" / "x.md").write_text("x", encoding="utf-8")
        self.assertIn("MANIFEST_ROOM_UNDECLARED", self.rules())

    def test_unknown_room(self):
        self.write(rooms={"Basement": {}})
        self.assertIn("MANIFEST_ROOM_UNKNOWN", self.rules())

    def test_missing_manifest(self):
        self.assertIn("MANIFEST_MISSING", self.rules())

    def test_invalid_json(self):
        (self.home / "CANONICAL-SOURCE.json").write_text("not json", encoding="utf-8")
        self.assertIn("MANIFEST_INVALID", self.rules())


if __name__ == "__main__":
    unittest.main()
