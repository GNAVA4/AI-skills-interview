#!/usr/bin/env python3
"""
Antigravity PreToolUse Hook — Deterministic Destructive Command Guard

Inspects run_command invocations:
- `deny` on catastrophic commands (root wipes, force-push to main/master, DROP DATABASE)
- `force_ask` on irreversible/high-risk commands (git reset --hard, rm -rf, DROP TABLE, .env overwrite)
- `{"decision": "allow"}` for normal commands (Antigravity PreToolUse requires explicit `decision`;
  returning `{}` causes a silent deny).
"""

from __future__ import annotations

import json
import re
import sys

# Catastrophic patterns — always hard-blocked
DENY_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(/|~|\$HOME)(\s|$)", re.I), "Catastrophic recursive delete on root or home directory."),
    (re.compile(r"\bRemove-Item\b[^\n]*-Recurse[^\n]*-Force[^\n]*\b([A-Za-z]:\\|/|~)\s*$", re.I), "Catastrophic recursive delete on drive root or home."),
    (re.compile(r"\bgit\s+push\b[^\n]*(--force\b|-f\b)[^\n]*\b(main|master)\b", re.I), "Force-pushing to main/master is blocked by harness policy."),
    (re.compile(r"\bDROP\s+DATABASE\b", re.I), "DROP DATABASE is blocked by harness policy."),
    (re.compile(r"\bTRUNCATE\s+TABLE\b", re.I), "TRUNCATE TABLE is blocked by harness policy."),
    (re.compile(r"\b(Format-Volume|mkfs\.|dd\s+if=.*of=/dev/)", re.I), "Disk formatting / raw device overwrite is blocked."),
]

# Irreversible or high-blast-radius patterns — always require explicit user confirmation
FORCE_ASK_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bgit\s+reset\s+--hard\b", re.I), "Irreversible git reset --hard discards uncommitted work."),
    (re.compile(r"\bgit\s+clean\s+-[a-zA-Z]*f", re.I), "Irreversible git clean deletes untracked files."),
    (re.compile(r"\bgit\s+push\b[^\n]*(--force|--force-with-lease|-f\b)", re.I), "Force push rewrites remote history."),
    (re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f", re.I), "Recursive force delete (rm -rf) cannot be undone."),
    (re.compile(r"\bRemove-Item\b[^\n]*-Recurse[^\n]*-Force", re.I), "Recursive force delete (Remove-Item -Recurse -Force) cannot be undone."),
    (re.compile(r"\b(DROP\s+TABLE|ALTER\s+TABLE)\b", re.I), "Destructive SQL DDL operation detected."),
    (re.compile(r"(>|Set-Content|Out-File)\s+[^\n]*\.env\b", re.I), "Command appears to overwrite a .env secrets/config file."),
]


def extract_command(payload: dict) -> str:
    tool_call = payload.get("toolCall") or {}
    args = tool_call.get("args") or {}
    for key in ("CommandLine", "commandLine", "command", "cmd"):
        val = args.get(key)
        if isinstance(val, str) and val.strip():
            return val
    return ""


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
    except Exception:
        print(json.dumps({"decision": "allow"}))
        return 0

    cmd = extract_command(payload)
    if not cmd:
        print(json.dumps({"decision": "allow"}))
        return 0

    for pattern, reason in DENY_PATTERNS:
        if pattern.search(cmd):
            print(json.dumps({"decision": "deny", "reason": f"[Harness Guard] {reason}"}, ensure_ascii=False))
            return 0

    for pattern, reason in FORCE_ASK_PATTERNS:
        if pattern.search(cmd):
            print(json.dumps({"decision": "force_ask", "reason": f"[Harness Guard] {reason} Confirm before executing."}, ensure_ascii=False))
            return 0

    # Explicit allow is REQUIRED by Antigravity PreToolUse (empty {} is treated as deny)
    print(json.dumps({"decision": "allow"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
