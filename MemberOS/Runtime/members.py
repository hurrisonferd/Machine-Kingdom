"""Member names, aliases, identity state and home paths, from MemberOS/Registry.json.

Registration and home availability are separate questions. A registered identity may
have no public home yet (`PENDING_MIGRATION`) or may be prohibited from loading (`HOLD`);
an explicit HOLD overrides the filesystem. Only `AVAILABLE` may be loaded.

Usage (from the repository root):
  python MemberOS/Runtime/members.py check   # exit 1 on registry problems
"""
from __future__ import annotations

import json
import re
import sys
from functools import lru_cache
from pathlib import Path

REGISTRY = Path("MemberOS/Registry.json")
MEMBERS = Path("MemberOS/Members")
SAFE_NAME = re.compile(r"^[A-Z0-9][A-Z0-9_-]{0,63}$")
STATES = {"AVAILABLE", "PENDING_MIGRATION", "HOLD", "UNKNOWN"}
STORED_STATES = {"PENDING_MIGRATION", "HOLD"}
_DEFAULT_REGISTRY = Path(__file__).resolve().parents[2] / REGISTRY


class MemberUnavailable(LookupError):
    """A registered identity whose home may not be loaded."""


@lru_cache(maxsize=None)
def _registry(registry: Path) -> dict:
    data = json.loads(registry.read_text(encoding="utf-8"))
    return data if isinstance(data, dict) else {}


def _aliases(registry: Path) -> dict[str, str]:
    return {str(k).upper(): str(v).upper() for k, v in (_registry(registry).get("aliases") or {}).items()}


def _identities(registry: Path) -> dict[str, dict]:
    raw = _registry(registry).get("identities") or {}
    return {str(k).upper(): (v if isinstance(v, dict) else {}) for k, v in raw.items()}


def canonical_member(raw: str, registry: Path = _DEFAULT_REGISTRY) -> str:
    """Upper-case the name, apply aliases, and reject anything unsafe as a directory name."""
    key = (raw or "").strip().upper()
    key = _aliases(registry).get(key, key)
    if not SAFE_NAME.fullmatch(key):
        raise ValueError(f"invalid member name: {raw!r}")
    return key


def repo_root(start: Path | None = None) -> Path:
    here = (start or Path(__file__)).resolve()
    for parent in (here, *here.parents):
        if (parent / REGISTRY).is_file():
            return parent
    raise SystemExit("repository root not found (no MemberOS/Registry.json)")


def home(root: Path, member: str) -> Path:
    return root / MEMBERS / member


def resolve(raw: str, registry: Path = _DEFAULT_REGISTRY, root: Path | None = None) -> dict:
    """Return {member, state, home} without treating a missing home as a bad name."""
    member = canonical_member(raw, registry)
    stored = str(_identities(registry).get(member, {}).get("state", "")).upper()
    path = home(root or repo_root(), member)
    if stored == "HOLD":
        return {"member": member, "state": "HOLD", "home": None}
    if stored == "PENDING_MIGRATION":
        return {"member": member, "state": "PENDING_MIGRATION", "home": None}
    if path.is_dir():
        return {"member": member, "state": "AVAILABLE", "home": path}
    return {"member": member, "state": "UNKNOWN", "home": None}


def require_home(raw: str, registry: Path = _DEFAULT_REGISTRY, root: Path | None = None) -> Path:
    found = resolve(raw, registry, root)
    if found["state"] != "AVAILABLE":
        raise MemberUnavailable(f"{found['member']} is {found['state']}; no home to load")
    return found["home"]


def problems(registry: Path = _DEFAULT_REGISTRY, root: Path | None = None) -> list[str]:
    root = root or repo_root()
    aliases = _aliases(registry)
    identities = _identities(registry)
    out: list[str] = []
    for key, target in sorted(aliases.items()):
        if not key.strip():
            out.append("alias key is empty")
        if not SAFE_NAME.fullmatch(target):
            out.append(f"alias {key!r} targets unsafe name {target!r}")
        elif not (home(root, target).is_dir() or identities.get(target, {}).get("state") in STORED_STATES):
            out.append(f"alias {key!r} targets unknown identity {target!r}")
    for name, entry in sorted(identities.items()):
        state = str(entry.get("state", "")).upper()
        if not SAFE_NAME.fullmatch(name):
            out.append(f"identity {name!r} is not a safe name")
        if state not in STORED_STATES:
            out.append(f"identity {name}: stored state must be PENDING_MIGRATION or HOLD")
        if state == "PENDING_MIGRATION" and home(root, name).is_dir():
            out.append(f"identity {name}: PENDING_MIGRATION but a home exists")
    return out


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else "check"
    if cmd == "check":
        found = problems()
        for problem in found:
            print(f"MEMBERS {problem}")
        print(f"members: {len(_aliases(_DEFAULT_REGISTRY))} alias(es), "
              f"{len(_identities(_DEFAULT_REGISTRY))} non-available identit(ies), {len(found)} problem(s)")
        return 1 if found else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
