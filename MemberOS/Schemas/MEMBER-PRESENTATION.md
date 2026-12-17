# Member presentation block

Presentation is publication metadata, not identity. A home may carry an optional `presentation`
block in `CANONICAL-SOURCE.json` after Raven approves the exact values and their source.

No block means **HOLD**. A home without a block may still show an observed symbol from its own
`README.md`, but observed is not canonical.

## Shape

```json
{
  "presentation": {
    "display_name": "<name>",
    "emoji": "<canonical emoji>",
    "color_family": "<canonical family>",
    "panel_border_hex": "#RRGGBB",
    "dispatch": ["<function>", "<function>"],
    "source": {
      "file": "<approved source file>",
      "revision": "<approved source revision>",
      "path": "<JSON pointer inside the source>",
      "blob": "<40-character source blob hash>",
      "approved_by": "Raven",
      "date": "YYYY-MM-DD"
    }
  }
}
```

## Rules

- `display_name`, `emoji`, `color_family` and `panel_border_hex` are required and non-empty.
- `panel_border_hex` is exactly `#` plus six hexadecimal digits.
- `dispatch` is a non-empty list of non-empty strings: what this member is called for.
- `source` is required. It records the file, revision and JSON pointer the values came from, the
  blob hash when available, Raven's approval and the approval date.
- `approved_by` must be `Raven`. A carrier, an import or a profile does not approve presentation.
- A block is all-or-nothing. Do not publish a partial colour, a guessed symbol or an unapproved
  family.
- Owner-native visual sources and explicit Raven corrections supersede a shared default. When they
  disagree, record the owner-native value only after Raven settles the conflict.
- The block never grants identity, voice, memory or authority. It is a thin visual contract.

## Owner-native override

When an owner-native source supersedes a shared default, keep the shared block and add:

```json
{
  "owner_native_override": {
    "file": "<owner-native source>",
    "revision": "<source revision>",
    "path": "<pointer inside the source>",
    "blob": "<40-character blob hash>",
    "approved_by": "Raven",
    "date": "YYYY-MM-DD",
    "fields": ["emoji", "color_family", "panel_border_hex"]
  }
}
```

The block's final fields carry the owner-native values. `fields` names exactly what the override
replaces and may contain only `emoji`, `color_family` and `panel_border_hex`. The override source
needs the same Raven approval as `source`. Use this when a shared marker is the general default but
the member's own room is authoritative for a value.

## Code

| Command | Behaviour |
|---|---|
| `python MemberOS/Runtime/presentation.py check` | Validates every block; exits 1 on findings. |
| `python MemberOS/Runtime/presentation.py show MEMBER` | Prints the approved block, or the observed HOLD view. |

`presentation.read()` returns the block or `None`. `presentation.render()` never invents approval:
it returns `status: HOLD` until a valid block exists.
