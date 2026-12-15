# BlackwallOS

Publication gate for the public Machine Kingdom repository. On a public repository Blackwall cannot lock a
room, so it checks what is about to be committed.

```bash
python RavenOS/BlackwallOS/Runtime/blackwall_gate.py          # scan the repository; exit 1 on findings
python -m unittest discover -s RavenOS/BlackwallOS/Tests
```

| Rule | Fails on |
|---|---|
| `CREDENTIAL` | GitHub, Anthropic, OpenAI-style, AWS, Google and Slack tokens; PEM private keys; JWTs |
| `PRIVACY_CLASS` | a JSON `privacy` or `privacy_class` value other than `STANDARD` or `PUBLIC` |
| `EMAIL` | an email address other than no-reply and `example.*` addresses |
| `PHONE` | a phone-number-shaped string |
| `LARGE_FILE` | files over 10 MB |
| `INVALID_JSON` | JSON that does not parse |

Findings print path, line and rule only, never the matched text. A line containing `blackwall:allow` is
skipped; say why on the same line.

Member homes have a second gate, `MemberOS/Runtime/home_check.py`: unapproved card rows and carrier text in front doors.
