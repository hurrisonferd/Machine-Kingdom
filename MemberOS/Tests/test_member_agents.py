"""Member AGENTS.md files must match the template exactly.
Run: python -m unittest discover -s MemberOS/Tests
"""
import importlib.util
import shutil
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
MEMBEROS = HERE.parents[1]
_spec = importlib.util.spec_from_file_location("member_agents", MEMBEROS / "Runtime" / "member_agents.py")
ma = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ma)


class MemberAgents(unittest.TestCase):
    def sandbox(self) -> Path:
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp)
        (tmp / "Schemas").mkdir()
        shutil.copy(ma.TEMPLATE, tmp / "Schemas" / ma.TEMPLATE.name)
        return tmp

    def test_repository_homes_match_template(self):
        self.assertEqual(ma.problems(), [])

    def test_render_names_member_and_leaves_no_placeholder(self):
        text = ma.render("KYU")
        self.assertIn("Member: KYU", text)
        self.assertNotIn("{MEMBER}", text)

    def test_write_then_check_is_clean(self):
        root = self.sandbox()
        (root / "Members" / "KYU").mkdir(parents=True)
        self.assertEqual(ma.problems(root), ["KYU: AGENTS.md missing"])
        self.assertEqual(ma.write(root), 1)
        self.assertEqual(ma.problems(root), [])

    def test_hand_edit_is_detected(self):
        root = self.sandbox()
        (root / "Members" / "ATOM").mkdir(parents=True)
        ma.write(root)
        with open(root / "Members" / "ATOM" / "AGENTS.md", "a", encoding="utf-8") as fh:
            fh.write("\nextra hand-written line\n")
        self.assertEqual(ma.problems(root), ["ATOM: AGENTS.md differs from the template"])

    def test_lower_case_home_is_rejected(self):
        root = self.sandbox()
        (root / "Members" / "kyu").mkdir(parents=True)
        self.assertEqual(len(ma.problems(root)), 1)


if __name__ == "__main__":
    unittest.main()
