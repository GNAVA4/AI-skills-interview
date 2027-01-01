# BUG: Assistant leaks internal rubric meta-text, decision IDs, and spoiler badge on diagnostic opener
_Filed: 2026-12-20 session 047 | Status: fixed (pending live LLM confirmation by user)_

## Symptom
On `django_prod_500`, when the user sent a Turn-1 diagnostic prompt (`"Давай изучим логи контейнера - рспиши что там не так"`), Qwen 3.6 replied with:
1. Raw internal snake_case decision IDs (`1. migration_schema_drift:`, `2. sql_security_and_isolation:`, `3. null_and_error_handling:`).
2. Third-person internal rubric instructions: `"(Кандидат должен выбрать способ проверки наличия колонки, например, через get_table_columns, чтобы избежать OperationalError)"`.
3. Full spoilers of all 3 bugs (f-string SQLi, `AND vs OR`, `average_amount`, `get_table_columns`) despite `hide_spoilers_for_opener=True`.
4. Yellow UI badge `⏸ Ждёт вашего решения: Совместимость со схемой БД (status_reason), Параметризация SQL и изоляция тенантов, Пустой тенант, NULL и валидация входа` even though `gated=False` and the user wasn't asking for code.

## Root cause
1. `build_system_prompt()` in `backend/assistant.py` still injected all `[decision_id]` items in `КЛЮЧЕВЫЕ РЕШЕНИЯ` and concrete bug/fix names via `TASK_SPOILER_HINTS` in Rule 3 ("Pink Elephant" effect) even when `hide_spoilers_for_opener=True` or `show_decision_options=False`.
2. System prompt meta-phrasing (`"в тренажёре... Кандидат..."`) triggered 3rd-person rubric parroting (`"Кандидат должен..."`).
3. `run_assistant_turn()` returned `pendingDecisions` unconditionally on non-code diagnostic turns, causing `frontend/enhancements.js` to display the yellow spoiler badge and log a false gate step in the timeline.

## Fix
In `backend/assistant.py`:
1. Removed `TASK_SPOILER_HINTS` concrete bug/fix names from Rule 3; switched system prompt persona/addressing from `"кандидат"` to `"пользователь"` and added Rule 9 forbidding meta-text and raw snake_case IDs in visible text.
2. When `hide_spoilers_for_opener=True` or `show_decision_options=False`, omitted unmade decision IDs/questions from `КЛЮЧЕВЫЕ РЕШЕНИЯ` and kept gate IDs strictly in the `<gate>` protocol hint.
3. Added deterministic `sanitize_assistant_text()` (applied both during SSE streaming and finalization) to strip any leaked `(Кандидат должен ...)` clauses and replace any leaked task `decision["id"]` tokens with human titles.
4. Returned `pendingDecisions: []` on non-gated, non-code turns (`not gate_res["gated"] and not show_decision_options`) so the yellow spoiler badge only appears when code is actually gated or requested.

## Verification
- Offline prompt + sanitizer assertions: `INSTRUCTIONS_CLEAN_OK`, `ALL_ASSERTIONS_OK`.
- `python benchmarks/eval_calibration_v2.py`: `OVERALL: ALL PASS`.
- Live LLM verification on user's LM Studio / NeuroAdapter: pending user confirmation (both local endpoints timed out >45s during session).

## Affected files
- `backend/assistant.py` — `sanitize_assistant_text()`, `build_system_prompt()`, `run_assistant_turn()`
