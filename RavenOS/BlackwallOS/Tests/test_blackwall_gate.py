"""Tests for the Blackwall publication gate.

Secret-shaped fixtures are assembled at runtime from fragments, so this file itself
stays clean under the gate.
Run: python -m unittest discover -s RavenOS/BlackwallOS/Tests
"""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
REPO = HERE.parents[3]
_spec = importlib.util.spec_from_file_location("blackwall_gate", HERE.parents[1] / "Runtime" / "blackwall_gate.py")
gate = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gate)

FAKE_GITHUB = "gh" + "p_" + "A1b2C3d4" * 5
FAKE_PEM = "-----BEGIN " + "RSA PRIVATE" + " KEY-----"
FAKE_EMAIL = "someone" + "@" + "mail-provider.test"
FAKE_PHONE = "555" + "-867-" + "5309"


class Gate(unittest.TestCase):
    def run_on(self, files: dict) -> list:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, content in files.items():
                p = root / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(content if isinstance(content, bytes) else content.encode())
            return gate.scan(root)

    def rules(self, files: dict) -> set:
        return {f["rule"] for f in self.run_on(files)}

    def test_clean_files_pass(self):
        self.assertEqual(self.run_on({"README.md": "# Hello\nCommit as noreply@anthropic.com\n",
                                      "a.json": json.dumps({"privacy_class": "STANDARD"})}), [])

    def test_credentials_fail_without_printing_value(self):
        findings = self.run_on({"x.txt": f"token = {FAKE_GITHUB}\n", "k.pem": FAKE_PEM + "\n"})
        self.assertEqual({f["rule"] for f in findings}, {"CREDENTIAL"})
        self.assertFalse(any(FAKE_GITHUB in json.dumps(f) for f in findings))

    def test_long_hyphenated_words_are_not_openai_keys(self):
        slug = "risk-" + "assessment-and-mitigation-plan-v2-final"
        self.assertEqual(self.rules({"n.md": f"see {slug}\n"}), set())
        self.assertEqual(self.rules({"n.md": "key " + "sk" + "-" + "Q7" * 20 + "\n"}), {"CREDENTIAL"})

    def test_private_privacy_class_fails(self):
        for value in ("PRIVATE_CANON", "PROTECTED_CONTINUITY", "MEMBER_SCOPED", "GRID_INTERNAL"):
            self.assertEqual(self.rules({"m.json": json.dumps({"items": [{"privacy_class": value}]})}),
                             {"PRIVACY_CLASS"}, value)
        self.assertEqual(self.rules({"m.json": json.dumps({"privacy": "PUBLIC"})}), set())

    def test_personal_contact_details_fail(self):
        self.assertEqual(self.rules({"n.md": f"mail {FAKE_EMAIL}\n"}), {"EMAIL"})
        self.assertEqual(self.rules({"n.md": f"call {FAKE_PHONE}\n"}), {"PHONE"})
        self.assertEqual(self.rules({"n.md": "x@users.noreply.github.com and v1.2.3\n"}), set())

    def test_allow_marker_is_line_scoped(self):
        self.assertEqual(self.rules({"n.md": f"{FAKE_EMAIL} blackwall:allow fixture\n{FAKE_PHONE}\n"}), {"PHONE"})

    def test_large_file_and_invalid_json(self):
        self.assertEqual(self.rules({"big.bin": b"\0" * (gate.MAX_BYTES + 1)}), {"LARGE_FILE"})
        self.assertEqual(self.rules({"bad.json": "{nope"}), {"INVALID_JSON"})

    def test_repository_is_clean(self):
        findings = gate.scan(REPO)
        self.assertEqual(findings, [], "\n".join(f"{f['rule']} {f['path']}:{f['line']}" for f in findings))


if __name__ == "__main__":
    unittest.main()
