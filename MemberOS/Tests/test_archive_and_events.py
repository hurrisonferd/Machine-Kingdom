"""Approved-only publication from the archive, and the shared-events index.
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
import home_check as hc  # noqa: E402
import member_packet as mp  # noqa: E402


class Archive(unittest.TestCase):
    """A fake private archive with the Jarvis-Private layout, and an empty public kingdom."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        self.archive, self.root = base / "archive", base / "kingdom"
        self.root.mkdir()
        self.dep("KYU", "a.json", {"member": "KYU", "shared_event_id": "ev-council", "privacy_class": "STANDARD",
                                   "summary": "Council night.", "dialogue_excerpts": [
                                       {"speaker": "KYU", "quote": "Order! ORDER in the bunny court!"},
                                       {"speaker": "KYU", "quote": "As an AI, I don't have feelings."}]})
        self.dep("KYU", "b.json", {"member": "KYU", "shared_event_id": "ev-pending", "privacy_class": "STANDARD",
                                   "summary": "NOT_YET_APPROVED_TEXT"})
        self.dep("KYU", "c.json", {"member": "KYU", "shared_event_id": "ev-private", "privacy_class": "REVIEW_REQUIRED",
                                   "summary": "PROTECTED_SECRET_TEXT"})
        self.dep("ATOM", "m.json", {"member": "ATOM", "shared_event_id": "ev-council", "privacy_class": "STANDARD",
                                    "summary": "Council night, microwave edition."})
        self.dep("ATOM", "n.json", {"member": "ATOM", "shared_event_id": "ev-solo", "privacy_class": "STANDARD",
                                    "summary": "Solo tinkering."})
        self.approve("KYU", {"ev-council"})
        self.approve("ATOM", {"ev-council", "ev-solo"})

    def tearDown(self):
        self.tmp.cleanup()

    def dep(self, member, name, data):
        p = self.archive / ci.ARCHIVE_MEMBERS / member / "Deposits" / "2026" / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(data))

    def approve(self, member, events):
        """Write the archive ledger the way the archive's own gate would (no carrier suspects)."""
        base = self.archive / ci.ARCHIVE_MEMBERS / member
        items, _ = ci.scan(self.archive, member, base / "Deposits")
        rows = [{"event": i["event"], "item_sha256": i["item_sha256"], "source_blob": i["source_blob"],
                 "recorded_by": "CLAUDE_CODE", "recorded_at": "2026-12-15T00:00:00Z", "instruction": "Approve all events",
                 "override_flag": False}
                for i in items if i["event"] in events and i["integrity"] != "SUSPECTED_CARRIER_ARTIFACT"]
        p = base / "Reviews" / "OWNER-REVIEW.v2.json"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps({"schema": ci.LEDGER_SCHEMA, "member": member, "authority": ci.LEDGER_AUTHORITY,
                                 "approved": rows, "revoked": []}))

    def published(self) -> str:
        return "".join(p.read_text() for p in self.root.rglob("*") if p.is_file())

    def test_import_publishes_approved_items_only(self):
        out = ci.import_archive(self.root, self.archive, "KYU")
        self.assertEqual(out["counts"]["promoted"], 2)
        texts = [r["text"] for k in mp.PREFIX for r in mp.characterization(self.root, "KYU").get(k, [])]
        self.assertEqual(sorted(texts), ["Council night.", "Order! ORDER in the bunny court!"])
        text = self.published()
        for absent in ("NOT_YET_APPROVED_TEXT", "PROTECTED_SECRET_TEXT", "As an AI"):
            self.assertNotIn(absent, text)
        self.assertFalse((self.root / "MemberOS/Members/KYU" / ci.DEPOSITS).exists())
        self.assertEqual(hc.check(self.root), [])

    def test_source_paths_name_the_archive(self):
        ci.import_archive(self.root, self.archive, "KYU")
        card = json.loads((self.root / "MemberOS/Members/KYU/CARD.json").read_text())
        rows = card[ci.SECTION]["history_events"] + card[ci.SECTION]["dialogue"]
        self.assertTrue(all(r["source_path"].startswith("Jarvis-Private:RavenOS/State/") for r in rows))

    def test_imported_ledger_holds_only_published_approvals(self):
        ci.import_archive(self.root, self.archive, "KYU")
        ledger = json.loads(ci.ledger_path(self.root, "KYU").read_text())
        card = json.loads((self.root / "MemberOS/Members/KYU/CARD.json").read_text())[ci.SECTION]
        published = {(r["item_sha256"], r["source_blob"]) for r in card["history_events"] + card["dialogue"]}
        self.assertEqual({(a["item_sha256"], a["source_blob"]) for a in ledger["approved"]}, published)

    def test_unapproved_deposits_are_refused(self):
        ci.import_archive(self.root, self.archive, "KYU")
        raw = self.root / "MemberOS/Members/KYU" / ci.DEPOSITS / "x.json"
        raw.parent.mkdir(parents=True)
        raw.write_text("{}")
        self.assertEqual({f["rule"] for f in hc.check(self.root)}, {"PRIVATE_DEPOSIT"})

    def test_compile_write_cannot_erase_imported_history(self):
        with self.assertRaises(SystemExit):
            ci.main(["compile", "NOBODY_HOME", "--write"])

    def test_shared_event_index_links_members_without_copying_text(self):
        ci.import_archive(self.root, self.archive, "KYU")
        ci.import_archive(self.root, self.archive, "ATOM")
        built = ev.build(self.root)
        self.assertEqual(list(built), ["ev-council.json"])          # ev-solo has one member: not shared
        doc = json.loads(built["ev-council.json"])
        self.assertEqual(sorted(doc["members"]), ["ATOM", "KYU"])
        self.assertNotIn("Council night", built["ev-council.json"])  # a join, not a second copy

    def test_event_index_check_catches_missing_and_hand_edited_files(self):
        ci.import_archive(self.root, self.archive, "KYU")
        ci.import_archive(self.root, self.archive, "ATOM")
        self.assertEqual(ev.problems(self.root), ["missing ev-council.json"])
        ev.write(self.root)
        self.assertEqual(ev.problems(self.root), [])
        f = self.root / ev.EVENTS / "ev-council.json"
        f.write_text(f.read_text().replace("ATOM", "PAIMON"))
        self.assertEqual(ev.problems(self.root), ["stale or hand-edited ev-council.json"])


if __name__ == "__main__":
    unittest.main()
