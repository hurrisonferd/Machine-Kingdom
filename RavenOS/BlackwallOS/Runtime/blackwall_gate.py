"""Blackwall publication gate for the public Machine Kingdom repository.

Everything merged here is public and permanent, so this gate checks what is about to be
committed, not who may read it. It fails on:

  CREDENTIAL      text that looks like an API key, token or private key
  PRIVACY_CLASS   a JSON "privacy" / "privacy_class" value other than STANDARD or PUBLIC
  EMAIL           an email address that is not a known no-reply or example address
  PHONE           something shaped like a phone number
  LARGE_FILE      a file over MAX_BYTES (large art belongs in project repositories)

Findings report the path, line and rule only. Matched text is never printed, so a real
credential is not copied into logs. A line containing the marker `blackwall:allow` is
skipped; every use of it is visible in review.

Usage: python RavenOS/BlackwallOS/Runtime/blackwall_gate.py [repo_root]
Exit status 0 = clean, 1 = findings.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Iterator

MAX_BYTES = 10 * 1024 * 1024
ALLOW_MARKER = "blackwall:allow"
PUBLIC_PRIVACY = {"STANDARD", "PUBLIC"}
PRIVACY_KEYS = {"privacy", "privacy_class"}

CREDENTIAL_PATTERNS = [
    re.compile(r"gh[pousr]_[A-Za-z0-9]{30,}"),                      # GitHub tokens
    re.compile(r"github_pat_[A-Za-z0-9_]{40,}"),                    # GitHub fine-grained
    re.compile(r"sk-ant-[A-Za-z0-9_\-]{20,}"),                      # Anthropic
    re.compile(r"(?<![A-Za-z0-9_\-])sk-(?:proj-)?[A-Za-z0-9_\-]{32,}"),  # OpenAI-style (not "task-…", "desk-…")
    re.compile(r"AKIA[0-9A-Z]{16}"),                                # AWS access key id
    re.compile(r"AIza[0-9A-Za-z_\-]{35}"),                          # Google API key
    re.compile(r"xox[abprs]-[A-Za-z0-9\-]{10,}"),                   # Slack
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),              # PEM private keys
    re.compile(r"eyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),  # JWTs (e.g. service keys)
]
EMAIL = re.compile(r"[A-Za-z0-9._%+\-]+@([A-Za-z0-9\-]+\.)+[A-Za-z]{2,}")
ALLOWED_EMAIL = re.compile(
    r"(^noreply@anthropic\.com$|@users\.noreply\.github\.com$|^noreply@github\.com$|@example\.(com|org|net)$)",
    re.IGNORECASE,
)
PHONE = re.compile(r"(?<![\w.])(?:\+?1[\s.\-])?\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4}(?![\w.])")


def tracked_files(root: Path) -> list[Path]:
    """Files git tracks or would add; falls back to a directory walk outside git."""
    try:
        out = subprocess.run(
            ["git", "-C", str(root), "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
            check=True, capture_output=True,
        ).stdout
        names = [n for n in out.decode("utf-8", "surrogateescape").split("\0") if n]
        return [root / n for n in sorted(set(names)) if (root / n).is_file()]
    except (OSError, subprocess.CalledProcessError):
        return sorted(p for p in root.rglob("*") if p.is_file() and ".git" not in p.relative_to(root).parts)


def _privacy_values(node: Any) -> Iterator[str]:
    if isinstance(node, dict):
        for key, value in node.items():
            if key in PRIVACY_KEYS and isinstance(value, str):
                yield value
            yield from _privacy_values(value)
    elif isinstance(node, list):
        for value in node:
            yield from _privacy_values(value)


def _line_of(text: str, needle: str) -> int:
    idx = text.find(needle)
    return text.count("\n", 0, idx) + 1 if idx >= 0 else 0


def scan_file(path: Path, rel: str) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    size = path.stat().st_size
    if size > MAX_BYTES:
        findings.append({"path": rel, "line": 0, "rule": "LARGE_FILE"})
    try:
        text = path.read_bytes().decode("utf-8")
    except UnicodeDecodeError:
        return findings  # binary: size check only
    for n, line in enumerate(text.splitlines(), 1):
        if ALLOW_MARKER in line:
            continue
        if any(p.search(line) for p in CREDENTIAL_PATTERNS):
            findings.append({"path": rel, "line": n, "rule": "CREDENTIAL"})
        if any(not ALLOWED_EMAIL.search(m.group(0)) for m in EMAIL.finditer(line)):
            findings.append({"path": rel, "line": n, "rule": "EMAIL"})
        if PHONE.search(line):
            findings.append({"path": rel, "line": n, "rule": "PHONE"})
    if path.suffix.lower() == ".json":
        try:
            data = json.loads(text)
        except ValueError:
            findings.append({"path": rel, "line": 0, "rule": "INVALID_JSON"})
        else:
            for value in _privacy_values(data):
                if value.upper() not in PUBLIC_PRIVACY:
                    line = _line_of(text, f'"{value}"')
                    if ALLOW_MARKER not in (text.splitlines()[line - 1] if line else ""):
                        findings.append({"path": rel, "line": line, "rule": "PRIVACY_CLASS"})
    return findings


def scan(root: Path) -> list[dict[str, Any]]:
    root = root.resolve()
    findings: list[dict[str, Any]] = []
    for path in tracked_files(root):
        findings.extend(scan_file(path, path.relative_to(root).as_posix()))
    return findings


def main(argv: list[str]) -> int:
    root = Path(argv[1]) if len(argv) > 1 else Path.cwd()
    findings = scan(root)
    for f in findings:
        print(f"BLACKWALL {f['rule']}: {f['path']}:{f['line']}")
    print(f"blackwall: {len(findings)} finding(s)")
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
