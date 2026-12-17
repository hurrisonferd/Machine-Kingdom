"""Shared-event joins: candidates, confirmed pointers, and the empty-index failure.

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
import events as ev  # noqa: E402


class RegisterFixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        self.archive, self.root = base / "archive", base / "kingdom"
        self.root.mkdir()
        self.dep("ATOM", "a.json", {"member": "ATOM", "shared_event_id": "ev-atom",
                                    "privacy_class": "STANDARD", "summary": "Atom account."})
        self.dep("KYU", "k.json", {"member": "KYU", "shared_event_id": "ev-kyu",
                                   "privacy_class": "STANDARD", "summary": "Kyu account."})
        self.approve("ATOM", {"ev-atom"})
        self.approve("KYU", {"ev-kyu"})
        ci.import_archive(self.root, self.archive, "ATOM")
        ci.import_archive(self.root, self.archive, "KYU")

    def tearDown(self):
        self.tmp.cleanup()

    def dep(self, member, name, data):
        path = self.archive / ci.ARCHIVE_MEMBERS / member / "Deposits" / "2026" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding="utf-8")

    def approve(self, member, events):
        base = self.archive / ci.ARCHIVE_MEMBERS / member
        items, _ = ci.scan(self.archive, member, base / "Deposits")
        rows = [{"event": i["event"], "item_sha256": i["item_sha256"], "source_blob": i["source_blob"],
                 "recorded_by": "CLAUDE_CODE", "recorded_at": "2026-12-15T00:00:00Z",
                 "instruction": "Approve all events", "override_flag": False}
                for i in items if i["event"] in events]
        path = base / "Reviews" / "OWNER-REVIEW.v2.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"schema": ci.LEDGER_SCHEMA, "member": member,
                                    "authority": ci.LEDGER_AUTHORITY, "approved": rows, "revoked": []}),
                        encoding="utf-8")

    def register(self, status):
        path = self.root / ev.REGISTER
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"schema": ev.REGISTER_SCHEMA, "events": {
            "ev-shared": {"status": status, "basis": "fixture",
                          "members": {"ATOM": ["ev-atom"], "KYU": ["ev-kyu"]}}}}), encoding="utf-8")

    def test_confirmed_join_produces_one_pointer_file(self):
        self.register("CONFIRMED")
        built = ev.build(self.root)
        self.assertEqual(list(built), ["ev-shared.json"])
        doc = json.loads(built["ev-shared.json"])
        self.assertEqual(sorted(doc["members"]), ["ATOM", "KYU"])
        self.assertNotIn("Atom account", built["ev-shared.json"])
        self.assertTrue(doc["members"]["ATOM"]["source_paths"])

    def test_candidate_join_produces_nothing(self):
        self.register("CANDIDATE")
        self.assertEqual(ev.build(self.root), {})

    def test_confirmed_join_without_index_is_not_healthy(self):
        self.register("CONFIRMED")
        self.assertIn("missing ev-shared.json", ev.problems(self.root))

    def test_confirmed_join_with_index_is_clean(self):
        self.register("CONFIRMED")
        ev.write(self.root)
        self.assertEqual(ev.problems(self.root), [])

    def test_register_requires_two_members(self):
        path = self.root / ev.REGISTER
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"schema": ev.REGISTER_SCHEMA, "events": {
            "ev-solo": {"status": "CONFIRMED", "members": {"ATOM": ["ev-atom"]}}}}), encoding="utf-8")
        self.assertTrue(ev.register_problems(self.root))

    def test_real_register_is_well_formed(self):
        root = HERE.parents[2]
        self.assertTrue(ev.load_register(root))
        self.assertEqual(ev.register_problems(root), [])


if __name__ == "__main__":
    unittest.main()
