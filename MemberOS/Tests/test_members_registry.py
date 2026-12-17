"""Name resolution and identity state are separate questions.

Run: python -m unittest discover -s MemberOS/Tests
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "MemberOS" / "Runtime"))
import members  # noqa: E402


class MembersRegistry(unittest.TestCase):
    def test_alias_resolves_to_an_available_home(self):
        found = members.resolve("LILI")
        self.assertEqual(found["member"], "LILITH")
        self.assertEqual(found["state"], "AVAILABLE")
        self.assertTrue(found["home"].is_dir())

    def test_final_wave_aliases_resolve_to_available_homes(self):
        for alias in ("ASTRÍDHE", "MELINOË", "JORMUNGANDR"):
            found = members.resolve(alias)
            self.assertEqual(found["state"], "AVAILABLE", alias)
            self.assertTrue(found["home"].is_dir())

    def test_pending_identity_resolves_without_a_home(self):
        path = Path(tempfile.mkdtemp()) / "Registry.json"
        path.write_text(json.dumps({"aliases": {"PENDINGALIAS": "PENDINGONE"},
                                    "identities": {"PENDINGONE": {"state": "PENDING_MIGRATION"}}}), encoding="utf-8")
        self.addCleanup(path.unlink, missing_ok=True)
        found = members.resolve("PENDINGALIAS", registry=path)
        self.assertEqual(found["state"], "PENDING_MIGRATION")
        self.assertIsNone(found["home"])
        with self.assertRaises(members.MemberUnavailable):
            members.require_home("PENDINGALIAS", registry=path)

    def test_unknown_identity_is_not_an_error(self):
        self.assertEqual(members.resolve("NOBODY")["state"], "UNKNOWN")

    def test_explicit_hold_overrides_filesystem(self):
        path = Path(tempfile.mkdtemp()) / "Registry.json"
        path.write_text(json.dumps({"aliases": {}, "identities": {"ATOM": {"state": "HOLD"}}}), encoding="utf-8")
        self.addCleanup(path.unlink, missing_ok=True)
        found = members.resolve("ATOM", registry=path)
        self.assertEqual(found["state"], "HOLD")
        self.assertIsNone(found["home"])
        with self.assertRaises(members.MemberUnavailable):
            members.require_home("ATOM", registry=path)

    def test_unsafe_name_is_rejected(self):
        with self.assertRaises(ValueError):
            members.canonical_member("../etc")

    def test_registry_has_no_problems(self):
        self.assertEqual(members.problems(), [])

    def test_available_packet_shape_is_unchanged(self):
        import member_packet as mp
        self.assertEqual(mp.packet(ROOT, "LILITH"),
                         {"member": "LILITH", "characterization": mp.characterization(ROOT, "LILITH"),
                          "private_continuity": "OFF"})


if __name__ == "__main__":
    unittest.main()
