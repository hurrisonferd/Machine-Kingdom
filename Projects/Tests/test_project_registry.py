"""Project homes: manifest checks, exact-text publication approval, generated registry.
Run: python -m unittest discover -s Projects/Tests
"""
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1] / "Runtime"))
import project_registry as pr  # noqa: E402

REV = "f57bd20891e153d93f61dd8488f280f81fa3ff97"
OTHER = "a" * 40


class Homes(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "KINGDOM.json").write_text("{}", encoding="utf-8")
        (self.root / "Projects" / "Runtime").mkdir(parents=True)
        (self.root / "Projects" / "Tests").mkdir()
        self.home = self.root / "Projects" / "Game"
        self.home.mkdir()
        (self.home / "README.md").write_text("# Game\n", encoding="utf-8")
        self.manifest = {"schema": pr.SCHEMA, "id": "Game", "name": "Game", "repository": "owner/game",
                         "visibility": "private", "pinned_revision": REV, "summary": "A game.",
                         "status": "In development.", "publication": {"approved_text": {}}}
        self.approve("README.md")

    def tearDown(self):
        self.tmp.cleanup()

    def save(self):
        (self.home / "PROJECT.json").write_text(json.dumps(self.manifest), encoding="utf-8")

    def approve(self, rel):
        digest = hashlib.sha256((self.home / rel).read_bytes()).hexdigest()
        self.manifest["publication"]["approved_text"][rel] = {"sha256": digest, "approved_by": "Raven", "date": "2026-12-15"}
        self.save()

    def ok(self):
        pr.write(self.root)
        return pr.problems(self.root)

    def revision(self, key, revision=REV, **extra):
        block = {"revision": revision, "by": "OpenHands", "date": "2026-12-17"}
        block.update(extra)
        self.manifest[key] = block
        self.save()

    def test_valid_home_passes_and_registry_points_at_manifest(self):
        self.assertEqual(self.ok(), [])
        reg = json.loads((self.root / pr.REGISTRY).read_text(encoding="utf-8"))
        self.assertEqual([p["manifest"] for p in reg["projects"]], ["Projects/Game/PROJECT.json"])
        self.assertEqual(reg["projects"][0]["pinned_revision"], REV)

    def test_runtime_and_tests_are_not_homes(self):
        self.assertEqual([h.name for h in pr.homes(self.root)], ["Game"])

    def test_unapproved_history_fails(self):
        (self.home / "HISTORY.md").write_text("Secret plans.\n", encoding="utf-8")
        self.assertTrue(any("HISTORY.md" in p and "UNAPPROVED_TEXT" in p for p in self.ok()))

    def test_edit_after_approval_fails_until_reapproved(self):
        (self.home / "HISTORY.md").write_text("Approved.\n", encoding="utf-8")
        self.approve("HISTORY.md")
        self.assertEqual(self.ok(), [])
        (self.home / "HISTORY.md").write_text("Approved. Plus an unapproved line.\n", encoding="utf-8")
        self.assertTrue(any("TEXT_CHANGED" in p for p in self.ok()))
        self.approve("HISTORY.md")
        self.assertEqual(self.ok(), [])

    def test_files_in_subfolders_need_approval_too(self):
        (self.home / "Milestones").mkdir()
        (self.home / "Milestones" / "apk.json").write_text("{}", encoding="utf-8")
        self.assertTrue(any("Milestones/apk.json" in p for p in self.ok()))

    def test_agents_md_needs_no_publication_approval(self):
        (self.home / "AGENTS.md").write_text("# AGENTS.md\n", encoding="utf-8")
        self.assertEqual(self.ok(), [])

    def test_approval_needs_approver_and_date(self):
        del self.manifest["publication"]["approved_text"]["README.md"]["approved_by"]
        self.save()
        self.assertTrue(any("approved_by" in p for p in self.ok()))

    def test_stale_or_hand_edited_registry_fails(self):
        self.assertEqual(self.ok(), [])
        self.manifest["status"] = "Released."
        self.save()
        self.assertTrue(any("stale" in p for p in pr.problems(self.root)))
        (self.root / pr.REGISTRY).unlink()
        self.assertTrue(any("missing" in p for p in pr.problems(self.root)))

    def test_manifest_fields_are_checked(self):
        self.manifest.update(id="Other", repository="not a repo", visibility="secret", pinned_revision="f57bd20", summary="")
        self.save()
        found = " | ".join(self.ok())
        for needle in ("id must equal", "owner/name", "public or private", "40-character", "summary"):
            self.assertIn(needle, found)

    def test_missing_readme_and_manifest(self):
        bare = self.root / "Projects" / "Empty"
        bare.mkdir()
        found = self.ok()
        self.assertIn("Empty: missing PROJECT.json", found)
        self.assertIn("Empty: missing README.md", found)

    def test_visibility_does_not_grant_publication(self):
        self.manifest["visibility"] = "public"
        self.save()
        (self.home / "HISTORY.md").write_text("Public repo, unapproved history.\n", encoding="utf-8")
        self.assertTrue(any("UNAPPROVED_TEXT" in p for p in self.ok()))

    def test_no_revision_claim_is_allowed(self):
        self.assertEqual(self.ok(), [])
        entry = json.loads((self.root / pr.REGISTRY).read_text(encoding="utf-8"))["projects"][0]
        self.assertNotIn("verified_revision", entry)
        self.assertNotIn("adopted_revision", entry)

    def test_verified_revision_is_checked(self):
        self.revision("verified_revision", method="source inspection")
        self.assertEqual(self.ok(), [])
        self.manifest["verified_revision"]["revision"] = "abc"
        self.save()
        self.assertTrue(any("verified_revision.revision" in p for p in self.ok()))
        self.manifest["verified_revision"]["revision"] = REV
        del self.manifest["verified_revision"]["method"]
        self.save()
        self.assertTrue(any("verified_revision.method" in p for p in self.ok()))

    def test_revision_date_must_be_iso(self):
        self.revision("verified_revision", method="source inspection")
        self.manifest["verified_revision"]["date"] = "17-12-2026"
        self.save()
        self.assertTrue(any("verified_revision.date" in p for p in self.ok()))

    def test_adopted_revision_needs_verified_match(self):
        self.revision("adopted_revision", evidence="native run")
        self.assertTrue(any("needs a verified_revision" in p for p in self.ok()))
        self.revision("verified_revision", method="source inspection")
        self.assertEqual(self.ok(), [])
        self.manifest["adopted_revision"]["revision"] = OTHER
        self.save()
        self.assertTrue(any("must match" in p for p in self.ok()))

    def test_registry_carries_revision_blocks(self):
        self.revision("verified_revision", method="source inspection")
        self.revision("adopted_revision", evidence="native run")
        self.assertEqual(self.ok(), [])
        entry = json.loads((self.root / pr.REGISTRY).read_text(encoding="utf-8"))["projects"][0]
        self.assertEqual(entry["verified_revision"]["revision"], REV)
        self.assertEqual(entry["adopted_revision"]["revision"], REV)

    def native(self):
        self.manifest.update(hosting="native_research", repository=pr.NATIVE_REPOSITORY,
                             visibility="public", source_path="Projects/Game", pinned_revision=None)
        self.save()

    def test_native_research_registry_is_deterministic(self):
        self.native()
        self.assertEqual(self.ok(), [])
        first = (self.root / pr.REGISTRY).read_bytes()
        self.assertEqual(self.ok(), [])
        self.assertEqual(first, (self.root / pr.REGISTRY).read_bytes())
        entry = json.loads(first)["projects"][0]
        self.assertEqual(entry["hosting"], "native_research")
        self.assertEqual(entry["source_path"], "Projects/Game")
        self.assertIsNone(entry["pinned_revision"])

    def test_native_research_rejects_invalid_bindings(self):
        for key, value in (("repository", "owner/game"), ("visibility", "private"),
                           ("source_path", "Projects/Other"), ("pinned_revision", REV)):
            with self.subTest(key=key):
                self.native()
                self.manifest[key] = value
                self.save()
                self.assertTrue(any(key in p for p in self.ok()))
        self.native()
        del self.manifest["pinned_revision"]
        self.save()
        self.assertTrue(any("pinned_revision" in p for p in self.ok()))

    def test_native_research_rejects_revision_claims_and_needs_approval(self):
        self.native()
        self.revision("verified_revision", method="source inspection")
        self.assertTrue(any("must not declare verified_revision" in p for p in self.ok()))
        del self.manifest["verified_revision"]
        self.save()
        (self.home / "HISTORY.md").write_text("Unapproved research.\n", encoding="utf-8")
        self.assertTrue(any("UNAPPROVED_TEXT" in p for p in self.ok()))

    def test_independent_pins_and_unknown_hosting(self):
        self.manifest["pinned_revision"] = None
        self.save()
        self.assertTrue(any("40-character" in p for p in self.ok()))
        self.manifest.update(hosting="unexpected", pinned_revision=REV)
        self.save()
        self.assertTrue(any("unknown hosting" in p for p in self.ok()))
        del self.manifest["hosting"]
        self.save()
        self.assertEqual(self.ok(), [])
        entry = json.loads((self.root / pr.REGISTRY).read_text())["projects"][0]
        self.assertNotIn("hosting", entry)
        self.assertNotIn("source_path", entry)


if __name__ == "__main__":
    unittest.main()
