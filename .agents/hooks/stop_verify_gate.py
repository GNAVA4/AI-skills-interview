#!/usr/bin/env python3
"""
Antigravity Stop Hook — Deterministic Integrity & Fast Verify Gate

Runs when the agent attempts to end a turn normally (terminationReason == "NO_TOOL_CALL").
Always checks `continuationActive` first to guarantee no infinite loops.

Checks performed:
1. If `.project-brain/STATE.json` exists, verifies it is valid JSON.
2. If `.project-brain/harness.json` configures a non-empty `verifyCommand` AND git shows
   modified files in the workspace, executes `verifyCommand` (bounded timeout) and blocks
   completion if it exits non-zero.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

VERIFY_CMD_TIMEOUT_SEC = 20  # Leaves headroom under the 30s hook timeout in hooks.json
MAX_OUTPUT_CHARS = 1200  # Bounds error feedback injected back to the agent


def resolve_project_root(payload: dict) -> Path:
    cwd = payload.get("cwd")
    if cwd:
        return Path(cwd)
    workspaces = payload.get("workspacePaths") or []
    if workspaces:
        return Path(workspaces[0])
    return Path.cwd()


def has_git_changes(root: Path) -> bool:
    try:
        proc = subprocess.run(
            ["git", "status", "--porcelain"],
            cwd=str(root),
            capture_output=True,
            text=True,
            timeout=5,
        )
        return proc.returncode == 0 and bool(proc.stdout.strip())
    except Exception:
        return False


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
    except Exception:
        print(json.dumps({"decision": "stop"}))
        return 0

    # Prevent infinite continuation loops and ignore canceled/errored turns
    if payload.get("continuationActive"):
        print(json.dumps({"decision": "stop"}))
        return 0
    if payload.get("terminationReason") not in (None, "", "NO_TOOL_CALL"):
        print(json.dumps({"decision": "stop"}))
        return 0

    root = resolve_project_root(payload)
    brain = root / ".project-brain"

    # 1. Verify STATE.json integrity if memory is active
    state_path = brain / "STATE.json"
    if state_path.exists():
        try:
            json.loads(state_path.read_text(encoding="utf-8-sig"))
        except Exception as exc:
            print(
                json.dumps(
                    {
                        "decision": "continue",
                        "reason": f"[Harness Stop Gate] .project-brain/STATE.json is invalid JSON ({exc}). Fix it and run `brain_tool.py sync` before completing.",
                    },
                    ensure_ascii=False,
                )
            )
            return 0

    # 2. Optional deterministic verify command when files were modified
    cfg_path = brain / "harness.json"
    if cfg_path.exists():
        try:
            cfg = json.loads(cfg_path.read_text(encoding="utf-8-sig"))
            verify_cmd = str(cfg.get("verifyCommand") or "").strip()
        except Exception:
            verify_cmd = ""

        if verify_cmd and has_git_changes(root):
            try:
                proc = subprocess.run(
                    verify_cmd,
                    cwd=str(root),
                    shell=True,
                    capture_output=True,
                    text=True,
                    timeout=VERIFY_CMD_TIMEOUT_SEC,
                )
                if proc.returncode != 0:
                    combined = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
                    snippet = combined[-MAX_OUTPUT_CHARS:]
                    print(
                        json.dumps(
                            {
                                "decision": "continue",
                                "reason": (
                                    f"[Harness Stop Gate] Configured verifyCommand failed "
                                    f"(`{verify_cmd}`, exit {proc.returncode}):\n{snippet}\n"
                                    f"Fix the failure or update tests before claiming completion."
                                ),
                            },
                            ensure_ascii=False,
                        )
                    )
                    return 0
            except subprocess.TimeoutExpired:
                print(
                    json.dumps(
                        {
                            "decision": "continue",
                            "reason": (
                                f"[Harness Stop Gate] verifyCommand `{verify_cmd}` timed out after "
                                f"{VERIFY_CMD_TIMEOUT_SEC}s. Run a fast targeted check or ask the user to run the slow suite."
                            ),
                        },
                        ensure_ascii=False,
                    )
                )
                return 0
            except Exception:
                pass

    print(json.dumps({"decision": "stop"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
