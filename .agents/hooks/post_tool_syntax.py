#!/usr/bin/env python3
"""
Antigravity PostToolUse Hook — Instant Syntax Gate (.py and .json)

Runs right after `edit_file` / `write_file`.
- For `.py` files: checks syntax via `compile()` in-process (~2-5 ms, no bytecode artifacts).
- For `.json` files: parses via `json.loads()` in-process (~2 ms).
- On valid files (or other extensions): returns `{}` leaving tool output untouched.
- On syntax/JSON errors: returns `{"overwriteResult": "..."}` so the agent sees the exact
  error line immediately on the same turn instead of discovering it 10 turns later.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path


def extract_target_path(payload: dict) -> Path | None:
    tool_call = payload.get("toolCall") or {}
    args = tool_call.get("args") or {}
    for key in ("Path", "TargetFile", "path", "file_path", "FilePath"):
        val = args.get(key)
        if isinstance(val, str) and val.strip():
            p = Path(val)
            if not p.is_absolute() and payload.get("cwd"):
                p = Path(payload["cwd"]) / p
            return p
    return None


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
    except Exception:
        print("{}")
        return 0

    # If the tool itself already errored, don't overwrite its error message
    if payload.get("error"):
        print("{}")
        return 0

    target = extract_target_path(payload)
    if not target or not target.exists() or not target.is_file():
        print("{}")
        return 0

    suffix = target.suffix.lower()
    if suffix == ".py":
        try:
            source = target.read_text(encoding="utf-8")
            compile(source, str(target), "exec")
        except SyntaxError as exc:
            msg = (
                f"File saved ({target.name}), BUT [Harness Syntax Check] FAILED:\n"
                f"Python SyntaxError at line {exc.lineno}, col {exc.offset}: {exc.msg}\n"
                f"Offending line: {(exc.text or '').strip()}\n"
                f"Fix this syntax error immediately before proceeding."
            )
            print(json.dumps({"overwriteResult": msg}, ensure_ascii=False))
            return 0
        except Exception:
            print("{}")
            return 0

    elif suffix == ".json":
        try:
            json.loads(target.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            msg = (
                f"File saved ({target.name}), BUT [Harness Syntax Check] FAILED:\n"
                f"Invalid JSON at line {exc.lineno}, col {exc.colno}: {exc.msg}\n"
                f"Fix this JSON syntax error immediately before proceeding."
            )
            print(json.dumps({"overwriteResult": msg}, ensure_ascii=False))
            return 0
        except Exception:
            print("{}")
            return 0

    print("{}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
