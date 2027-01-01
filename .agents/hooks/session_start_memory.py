#!/usr/bin/env python3
"""
Antigravity SessionStart Hook — Hot-Memory Snapshot Injector

Reads ONLY the compact hot tier (.project-brain/STATE.json + OPEN.md counts)
and injects a concise systemMessage at session startup so the agent gets
immediate orientation without bulk-reading cold history.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ARCHIVE_WARN_THRESHOLD = 10  # Mirrors project-memory SKILL.md active session cap


def resolve_project_root(payload: dict) -> Path:
    cwd = payload.get("cwd")
    if cwd:
        return Path(cwd)
    workspaces = payload.get("workspacePaths") or []
    if workspaces:
        return Path(workspaces[0])
    return Path.cwd()


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
    except Exception:
        print(json.dumps({"injectSteps": []}))
        return 0

    root = resolve_project_root(payload)
    brain = root / ".project-brain"

    if not brain.exists():
        msg = (
            "[Harness v2] No `.project-brain/` directory found in this workspace. "
            "If this is a new project, interview the user (Goal, Non-obvious design, Stack, Data, Constraints) "
            "and initialize memory via `python .agents/skills/project-memory/scripts/brain_tool.py init` before coding. "
            "Remember: no silent magic constants (ask or explicitly explain what/why in code + final summary) and evidence over claims."
        )
        print(json.dumps({"injectSteps": [{"systemMessage": {"systemMessage": msg}}]}, ensure_ascii=False))
        return 0

    lines = ["[Harness v2 — Hot Memory Snapshot]"]
    state_path = brain / "STATE.json"
    if state_path.exists():
        try:
            state = json.loads(state_path.read_text(encoding="utf-8-sig"))
            lines.append(
                f"Project: {state.get('project', '?')} | Status: {state.get('status', '?')} | "
                f"Updated: {state.get('updated', '?')} | Session: {state.get('session', '?')}"
            )
            if state.get("last_change"):
                lines.append(f"Last change: {state['last_change']}")
            open_bugs = state.get("open_bugs") or []
            open_tasks = state.get("open_tasks") or []
            pending = state.get("pending_verification") or []
            lines.append(
                f"Open: bugs={len(open_bugs)}, tasks={len(open_tasks)}, pending_verification={len(pending)}"
            )
        except Exception as exc:
            lines.append(f"WARNING: STATE.json failed to parse ({exc}). Fix it before closing work.")
    else:
        lines.append("WARNING: .project-brain/STATE.json is missing.")

    sess_dir = brain / "sessions"
    active_sessions = len(list(sess_dir.glob("*.md"))) if sess_dir.exists() else 0
    if active_sessions > ARCHIVE_WARN_THRESHOLD:
        lines.append(
            f"MAINTENANCE: .project-brain/sessions/ has {active_sessions} active files (> {ARCHIVE_WARN_THRESHOLD}). "
            f"Archive older sessions with `python .agents/skills/project-memory/scripts/brain_tool.py archive --keep {ARCHIVE_WARN_THRESHOLD}`."
        )

    # Surface any concurrent parallel session claims so agents don't clobber each other
    active_dir = brain / "active"
    if active_dir.exists():
        claim_files = sorted(active_dir.glob("*.json"))
        if claim_files:
            lines.append(
                f"PARALLEL SESSIONS ACTIVE ({len(claim_files)}) — warn the user before editing overlapping files (do NOT auto-create git branches; let the user decide):"
            )
            for cf in claim_files[:5]:
                try:
                    c = json.loads(cf.read_text(encoding="utf-8"))
                    lines.append(
                        f"  - {c.get('id', cf.stem)}: {c.get('intent', '?')} | files={c.get('files', [])}"
                    )
                except Exception:
                    lines.append(f"  - {cf.stem}: <unreadable claim>")

    lines.append(
        "Protocol: Read ONLY STATE.json, CONTEXT.md, OPEN.md upfront. NEVER bulk-read sessions/bugs/decisions — "
        "use `brain_tool.py search` or `memory-archaeologist`. "
        "Magic constants: ask first or explicitly document what/why inline + in your final response."
    )

    output = {
        "injectSteps": [
            {
                "systemMessage": {
                    "systemMessage": "\n".join(lines)
                }
            }
        ]
    }
    print(json.dumps(output, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
