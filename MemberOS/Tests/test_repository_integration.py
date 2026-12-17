"""Repository integration: assert the real tree, not a fixture.

Run: python -m unittest discover -s MemberOS/Tests
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "MemberOS" / "Runtime"))
import member_packet as mp  # noqa: E402

MEMBERS = ROOT / "MemberOS" / "Members"


def homes() -> list[Path]:
    return sorted(p for p in MEMBERS.iterdir() if p.is_dir())


class RepositoryIntegration(unittest.TestCase):
    def test_kingdom_member_count_matches_homes(self):
        kingdom = json.loads((ROOT / "KINGDOM.json").read_text(encoding="utf-8"))
        self.assertEqual(kingdom.get("member_homes"), len(homes()))

    def test_every_home_has_its_fixed_files(self):
        for home in homes():
            for name in ("README.md", "BIOGRAPHY.md", "AGENTS.md", "CANONICAL-SOURCE.json", "CARD.json"):
                self.assertTrue((home / name).is_file(), f"{home.name}: missing {name}")

    def test_every_home_delivers_an_approved_packet(self):
        for home in homes():
            delivered = mp.characterization(ROOT, home.name)
            self.assertEqual(delivered.get("status"), "OWNER_APPROVED_HISTORY", home.name)
            self.assertTrue(delivered.get("history_events") or delivered.get("dialogue"), home.name)


if __name__ == "__main__":
    unittest.main()
