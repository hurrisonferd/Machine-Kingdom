"""Generate and check each member home's AGENTS.md from the one template.

Every directory under MemberOS/Members/ is a member home. Its AGENTS.md must equal the
template rendered for that member's directory name, so loaders cannot drift apart.

Usage (from the repository root):
  python MemberOS/Runtime/member_agents.py check   # exit 1 if any home is missing or drifted
  python MemberOS/Runtime/member_agents.py write   # (re)generate every home's AGENTS.md
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

MEMBEROS = Path(__file__).resolve().parents[1]
TEMPLATE = MEMBEROS / "Schemas" / "MEMBER-AGENTS.template.md"
MEMBER_NAME = re.compile(r"^[A-Z][A-Z0-9_\-]*$")


def render(member: str, template: str | None = None) -> str:
    if not MEMBER_NAME.match(member):
        raise ValueError(f"member directory names are upper case: {member!r}")
    text = TEMPLATE.read_text(encoding="utf-8") if template is None else template
    return text.replace("{MEMBER}", member)


def homes(memberos: Path = MEMBEROS) -> list[Path]:
    members = memberos / "Members"
    return sorted(p for p in members.iterdir() if p.is_dir()) if members.is_dir() else []


def problems(memberos: Path = MEMBEROS) -> list[str]:
    template = (memberos / "Schemas" / "MEMBER-AGENTS.template.md").read_text(encoding="utf-8")
    out = []
    for home in homes(memberos):
        try:
            expected = render(home.name, template)
        except ValueError as exc:
            out.append(str(exc))
            continue
        agents = home / "AGENTS.md"
        if not agents.is_file():
            out.append(f"{home.name}: AGENTS.md missing")
        elif agents.read_text(encoding="utf-8") != expected:
            out.append(f"{home.name}: AGENTS.md differs from the template")
    return out


def write(memberos: Path = MEMBEROS) -> int:
    template = (memberos / "Schemas" / "MEMBER-AGENTS.template.md").read_text(encoding="utf-8")
    for home in homes(memberos):
        (home / "AGENTS.md").write_text(render(home.name, template), encoding="utf-8")
    return len(homes(memberos))


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else "check"
    if cmd == "write":
        print(f"member_agents: wrote {write()} AGENTS.md file(s)")
        return 0
    if cmd == "check":
        found = problems()
        for p in found:
            print(f"MEMBER_AGENTS {p}")
        print(f"member_agents: {len(homes())} home(s), {len(found)} problem(s)")
        return 1 if found else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
