---
trigger: always_on
description: Core non-negotiable engineering gates for evidence, magic values, and selective memory loading.
---

# Core Harness Invariants

1. **Evidence before completion:** Never claim a fix or feature works without actual observed output (test run, command output, log, or user verification). If verification is too slow/expensive, ask the user who should run it and mark it `pending_verification`.
2. **No silent magic values:** Whenever you introduce a non-obvious constant, timeout, threshold, retry count, batch size, limit, or hyperparameter not given by the user:
   - **Preferred:** Ask the user first with a concrete recommendation.
   - **Allowed fallback (when low-risk or clearly boilerplate):** Pick a sensible default, add an inline comment explaining *what it controls and why this value*, tag it `[assumed]` in `.project-brain/OPEN.md`, and explicitly list it in your final response to the user ("Constants introduced & why").
3. **Never bulk-read cold memory:** Only read `STATE.json`, `CONTEXT.md`, and `OPEN.md` at session start. Retrieve `sessions/`, `archive/`, `decisions/`, `bugs/`, and `insights/` selectively via `brain_tool.py search` or the `memory-archaeologist` subagent.
4. **Unique IDs for all memory files (multi-session safety):** Always create new `session`, `adr`, `bug`, `insight`, and `plan` files via `brain_tool.py new <kind> --slug "<slug>"` (or using `<type>_YYYYMMDD-HHMMSS_<hex4>_<slug>.md` with matching frontmatter `id:`) — never use sequential counters like `session_012` or `adr_005` that collide across parallel sessions.
5. **Preserve prior decisions:** If a request conflicts with an active ADR, stop and surface the conflict before editing code.
