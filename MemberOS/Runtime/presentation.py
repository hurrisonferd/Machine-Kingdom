#!/usr/bin/env python3
"""Read and validate a home's optional presentation block.

The block is publication metadata, not identity. It may appear only after Raven approves the exact
values and their source. A home without a block is HOLD: observed presentation may be shown, but it
is not canonical.

Usage:
  python MemberOS/Runtime/presentation.py check
  python MemberOS/Runtime/presentation.py show MEMBER
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from members import MEMBERS, MemberUnavailable, home, repo_root, require_home  # noqa: E402

SOURCE = "CANONICAL-SOURCE.json"
HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
BLOB = re.compile(r"^[0-9a-f]{40}$")
REQUIRED = ("display_name", "emoji", "color_family", "panel_border_hex", "dispatch", "source")
SOURCE_REQUIRED = ("file", "revision", "path", "approved_by", "date")
OVERRIDE_FIELDS = {"emoji", "color_family", "panel_border_hex"}


def read(home_dir: Path) -> dict[str, Any] | None:
    try:
        doc = json.loads((home_dir / SOURCE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    block = doc.get("presentation") if isinstance(doc, dict) else None
    return block if isinstance(block, dict) else None


def validate(block: Any, member: str) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []

    def add(rule: str, **extra: Any) -> None:
        found.append({"member": member, "rule": rule, **extra})

    if not isinstance(block, dict):
        return [{"member": member, "rule": "PRESENTATION_NOT_OBJECT"}]
    for key in REQUIRED[:4]:
        if not isinstance(block.get(key), str) or not block[key].strip():
            add("PRESENTATION_FIELD", field=key)
    hex_value = block.get("panel_border_hex")
    if isinstance(hex_value, str) and not HEX.fullmatch(hex_value):
        add("PRESENTATION_HEX", value=hex_value)
    dispatch = block.get("dispatch")
    if not isinstance(dispatch, list) or not dispatch or not all(
            isinstance(item, str) and item.strip() for item in dispatch):
        add("PRESENTATION_DISPATCH")
    source = block.get("source")
    if not isinstance(source, dict):
        add("PRESENTATION_SOURCE")
        return found
    for key in SOURCE_REQUIRED:
        if not isinstance(source.get(key), str) or not source[key].strip():
            add("PRESENTATION_SOURCE_FIELD", field=key)
    if source.get("approved_by") != "Raven":
        add("PRESENTATION_APPROVER", value=source.get("approved_by"))
    if isinstance(source.get("date"), str) and not DATE.fullmatch(source["date"]):
        add("PRESENTATION_DATE", value=source["date"])
    if "blob" in source and (not isinstance(source["blob"], str) or not BLOB.fullmatch(source["blob"])):
        add("PRESENTATION_BLOB", value=source.get("blob"))
    override = block.get("owner_native_override")
    if override is not None:
        if not isinstance(override, dict):
            add("PRESENTATION_OVERRIDE")
        else:
            fields = override.get("fields")
            if (not isinstance(fields, list) or not fields
                    or not all(isinstance(f, str) and f in OVERRIDE_FIELDS for f in fields)
                    or len(set(fields)) != len(fields)):
                add("PRESENTATION_OVERRIDE_FIELDS")
            for key in SOURCE_REQUIRED:
                if not isinstance(override.get(key), str) or not override[key].strip():
                    add("PRESENTATION_OVERRIDE_SOURCE_FIELD", field=key)
            if override.get("approved_by") != "Raven":
                add("PRESENTATION_OVERRIDE_APPROVER", value=override.get("approved_by"))
            if isinstance(override.get("date"), str) and not DATE.fullmatch(override["date"]):
                add("PRESENTATION_OVERRIDE_DATE", value=override["date"])
            if "blob" in override and (not isinstance(override["blob"], str)
                                       or not BLOB.fullmatch(override["blob"])):
                add("PRESENTATION_OVERRIDE_BLOB", value=override.get("blob"))
    return found


def observed(home_dir: Path) -> dict[str, Any]:
    """Owner-native observation, used only while no approved block exists."""
    out: dict[str, Any] = {"status": "HOLD", "display_name": home_dir.name, "emoji": None,
                           "color_family": None, "panel_border_hex": None, "source": None}
    readme = home_dir / "README.md"
    if not readme.is_file():
        return out
    for line in readme.read_text(encoding="utf-8").splitlines():
        if not line.startswith("# "):
            continue
        title = line[2:].strip()
        parts = title.split(maxsplit=1)
        if len(parts) == 2 and parts[0].isalnum():
            out["display_name"], out["emoji"] = parts[0], parts[1].strip()
        elif parts and not parts[0].isalnum():
            out["emoji"] = parts[0]
            out["display_name"] = parts[1].strip() if len(parts) > 1 else home_dir.name
        else:
            out["display_name"] = title
        out["source"] = {"file": "README.md"}
        break
    return out


def render(home_dir: Path) -> dict[str, Any]:
    block = read(home_dir)
    return observed(home_dir) if block is None else {"status": "APPROVED", **block}


def check(root: Path, members: tuple[str, ...] | None = None) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    roster = members or tuple(sorted(p.name for p in (root / MEMBERS).iterdir() if p.is_dir()))
    for member in roster:
        block = read(home(root, member))
        if block is not None:
            found += validate(block, member)
    return found


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["check", "show"])
    parser.add_argument("member", nargs="?")
    parser.add_argument("--root")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve() if args.root else repo_root()
    if args.command == "check":
        found = check(root)
        for item in found:
            detail = item.get("field") or item.get("value") or item.get("rule")
            print(f"{item['member']}: {item['rule']} {detail}")
        print(f"presentation: {len(found)} finding(s)")
        return 1 if found else 0
    if not args.member:
        parser.error("show needs MEMBER")
    try:
        home_dir = require_home(args.member, root=root)
    except MemberUnavailable as exc:
        print(f"presentation: {exc}")
        return 1
    print(json.dumps(render(home_dir), indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
