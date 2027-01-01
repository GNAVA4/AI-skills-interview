# AGENTS.md

Operating contract for AI coding agents working in this repository.
Works across Antigravity, OpenCode, Claude Code, Codex, and Cursor.
Detailed procedures live in `.agents/skills/` (loaded on demand); hard technical guardrails live in `.agents/hooks.json`.

---

## Project Snapshot

- **Stack:** Python 3.12+ stdlib (`sqlite3` / Turso Hrana HTTP v2), Vanilla JS/HTML/CSS (`frontend/`), NeuroAdapter (`qwen4-35b-a3b-m-3`) / LM Studio (`qwen4-35b-a3b`), Render.com
- **Install / Run:** Zero external deps; run locally via `python server.py` (`http://127.0.0.1:8765/index.html`)
- **Test (fast gate):** `python benchmarks/test_db_auth_security.py` (DB/auth/security + 8 sandboxed task runners)
- **JS syntax check:** `node --check frontend/app.js` (and touched files in `frontend/*.js`)
- **Protected paths:** `.env*`, `backend_config.json`, `data/*.db`, production Render/Turso credentials
- **Git memory policy:** `.project-brain/`, `.agents/`, and `AGENTS.md` are tracked in git in this repo (`[user]`)

---

## Severity Markers

- 🔴 **HARD GATE** — non-negotiable invariant. Stop and resolve before proceeding.
- 🟡 **GUIDANCE** — strong default. Deviate only with an explicit stated reason.

---

## 🔴 Hot Memory Protocol (Progressive Disclosure — NEVER Bulk-Read)

Persistent project memory lives in `.project-brain/`.
**NEVER read all files in `sessions/`, `bugs/`, `decisions/`, or `insights/` upfront** — bulk-reading causes context rot.

**At session start (if `.project-brain/` exists):**
1. Read ONLY the hot tier (~1–3k tokens):
   - `.project-brain/STATE.json`
   - `.project-brain/CONTEXT.md`
   - `.project-brain/OPEN.md`
2. If you need history, past bugs, or ADRs for the current task → query on demand via `python .agents/skills/project-memory/scripts/brain_tool.py search "<topic>"` or delegate to the `memory-archaeologist` subagent.
3. Summarize current state in 3–5 bullets, surface any active parallel session claims in `.project-brain/active/` (warn if overlapping; let the user decide about branching — never auto-create git branches), and state the **Task Intent** (one line).

**If `.project-brain/` does not exist:** do NOT start coding a new project until you interview the user (Goal, Non-obvious design, Stack, Data, Constraints) and initialize `.project-brain/` via `brain_tool.py init`.

**At the end of a logical task / milestone (NOT every micro-turn):**
- Create a collision-free worklog entry via `python .agents/skills/project-memory/scripts/brain_tool.py new session --slug "<topic>" --tags "<tags>"` (generates unique ID `<type>_YYYYMMDD-HHMMSS_<hex4>` so parallel sessions never overwrite each other). Focus on *why*, *dead ends*, *magic values*, *decisions*, and *evidence* — do not duplicate `git log`.
- Update `STATE.json`, `CONTEXT.md`, `OPEN.md` (when working in parallel sessions, re-read before editing so you don't overwrite another session's updates).
- Run `python .agents/skills/project-memory/scripts/brain_tool.py sync` to regenerate `INDEX.md`, verify zero duplicate IDs, validate memory, and check if `sessions/` needs archiving (>10 active files → archive older sessions into `.project-brain/archive/`).

---

## 🔴 Stop-and-Ask Triggers

Stop and confirm with the user — never act silently on:
1. **Irreversible / destructive operations** (deleting data, dropping/altering prod tables, force-push, overwriting user work).
2. **Contradicting an active ADR / memory decision** — surface the conflict and present options.
3. **Invented magic constants / thresholds / limits / hyperparameters** — prefer asking before introducing a non-obvious constant from thin air; if you choose a pragmatic default to keep moving, you MUST document *what it is, its value, why this value, and `[assumed]` provenance* both inline and in your final summary.
4. **Expensive operations** (full scans on large datasets, LLM-in-a-loop, long training/eval runs) — state estimated cost/time first.
5. **Ambiguous requirements or public API / schema contract breaks** — present options with a recommendation.
6. **Deleting pre-existing code unrelated to your task** — flag it, do not drive-by delete.
7. **Committing `.env*` files or tracking `.project-brain/` in git** — ask first (never silently commit secrets, never blindly block an intentional dev/template `.env`, and never assume `.project-brain/` should be pushed to git).

---

## 🔴 Evidence Over Claims

Never say "done", "fixed", or "should work" without observed evidence (command output, test result, run log, or explicit user confirmation for long/expensive checks). Unverified work stays marked `pending_verification` in `OPEN.md` and `STATE.json`.

---

## Context Offloading & Verification (Subagents)

- **Large codebase/history lookup** → delegate to `memory-archaeologist` (read-only, isolated context).
- **Heavy logs / failing test suites / stack traces** → delegate to `log-investigator` (read-only, isolated context).
- **Non-trivial diff before closing a task** → delegate to `diff-reviewer` (fresh-context review against ADRs, silent magic values, and test evidence).

---

## Skill Map (Load On Demand)

| Task / Trigger | Skill |
|---|---|
| How to reason, scope changes, constants, provenance, ML/data discipline | `project-behavior` |
| Lean spec & plan for genuinely large features / batch bugfixes (skip for small edits) | `spec-and-plan` |
| Pre-commit hygiene, `.env` confirmation, UI check, clean shipping | `verify-and-ship` |
| Memory lifecycle, unique IDs, parallel claims, archiving, compaction handoff | `project-memory` |
| System topology, Mermaid diagrams, structural changes | `project-architecture` |
| Filing bugs, insights, ADRs (with hard vs. conditional dead ends & prevention) | `project-bugs-insights` |
| Methodical 4-phase root-cause debugging | `systematic-debugging` |
