import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'Runtime'))
import home_check as hc


class JournalRoomTests(unittest.TestCase):
    def test_journal_markdown(self):
        self.assertTrue(hc.approvable('Journals/2026-12-15.md'))

    def test_journal_rejects_other_files(self):
        for name in ('Journals/.hidden.md', 'Journals/2026/entry.md', 'Journals/entry.json', 'Journals/entry.png'):
            self.assertFalse(hc.approvable(name), name)
