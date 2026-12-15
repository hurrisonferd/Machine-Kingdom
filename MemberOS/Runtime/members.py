"""Member names, aliases and home paths, resolved from MemberOS/Registry.json."""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

REGISTRY = Path("MemberOS/Registry.json")
MEMBERS = Path("MemberOS/Members")
SAFE_NAME = re.compile(r"^[A-Z0-9][A-Z0-9_-]{0,63}$")
_DEFAULT_REGISTRY = Path(__file__).resolve().parents[2] / REGISTRY


@lru_cache(maxsize=None)
def _aliases(registry: Path) -> dict[str, str]:
    data = json.loads(registry.read_text(encoding="utf-8"))
    return {str(k).upper(): str(v).upper() for k, v in (data.get("aliases") or {}).items()}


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
