# Session 047 — 2026-12-20 — Fix assistant meta-rubric leak, decision ID dump & diagnostic spoiler badge
← [session_046](./session_046_2026-12-20_dual-provider-lmstudio-neuroadapter.md)

## Session Intent
Eliminate leaked `"Кандидат должен..."` rubric text, raw snake_case decision IDs, Turn-1 bug spoilers, and unrequested `⏸ Ждёт вашего решения` badge on diagnostic opener turns (`django_prod_500` and all tasks).

## What actually happened
- Diagnosed 4 compounding causes in `backend/assistant.py`:
  1. `TASK_SPOILER_HINTS` in Rule 3 named exact bugs/fixes (`get_table_columns`, `OR is_archived`, `COALESCE`, `ZeroDivisionError`), causing a "Pink Elephant" leak in Qwen 3.6.
  2. `build_system_prompt()` listed `[migration_schema_drift]`, `[sql_security_and_isolation]`, `[null_and_error_handling]` in `КЛЮЧЕВЫЕ РЕШЕНИЯ` even on `hide_spoilers_for_opener=True` / `show_decision_options=False` turns.
  3. System prompt referred to the user as «кандидат» in a simulator, causing 3rd-person rubric leakage (`"(Кандидат должен выбрать ...)"`).
  4. `run_assistant_turn()` returned `pendingDecisions` unconditionally on non-code diagnostic turns, triggering the yellow `⏸ Ждёт вашего решения: ...` spoiler badge in `frontend/enhancements.js`.
- Fixed all 4 causes in `backend/assistant.py` and added deterministic `sanitize_assistant_text()` (live streaming + final output).
- Ran offline assertions + `benchmarks/eval_calibration_v2.py` (`OVERALL: ALL PASS`). Live LM Studio & NeuroAdapter probes timed out (>45s) in this environment, so live LLM verification is logged as pending user confirmation in `OPEN.md`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Hide unmade decisions + remove `TASK_SPOILER_HINTS` on diagnostic turns | Keep spoiler hints vs remove & rely on clean Rule 3 + Rule 9 + `sanitize_assistant_text()` | Naming exact bugs/fixes in negative prompt instructions causes LLMs to blurt them out | `[inferred]` |
| Suppress `pendingDecisions` when `not gated and not show_decision_options` | Hide in frontend vs omit in `run_assistant_turn()` | Fixes both yellow spoiler badge and false timeline gate entry while keeping `eval_assistant_gating.py` (delegation/code turns) intact | `[inferred]` |

## What works now (with evidence)
- Offline prompt inspection & sanitizer test (`django_prod_500`, exact screenshot prompt & leaked text) — `INSTRUCTIONS_CLEAN_OK`, `ALL_ASSERTIONS_OK`.
- `python benchmarks/eval_calibration_v2.py` — `OVERALL: ALL PASS` (all 14 scenarios/invariants pass).

## Files changed
- `backend/assistant.py` — removed `TASK_SPOILER_HINTS` pink-elephant leaks, hid unmade decision list on diagnostic turns, added Rule 9 anti-meta rule, added `sanitize_assistant_text()` (streaming + final), gated `pendingDecisions` on `gated or show_decision_options`.

## Magic values introduced
- None.

## Bugs found → [bug_2026-12-20_assistant-meta-rubric-leak.md](../bugs/bug_2026-12-20_assistant-meta-rubric-leak.md)

## End state
Backend fix implemented and verified offline; live LM Studio/NeuroAdapter reply check pending user verification.

## Session Intent check
Achieved for backend logic & offline regression suite; live LLM response check left as pending verification in `OPEN.md`.
