# Session 025 — 2026-12-13 — Assistant Grounding, Decision Autonomy, Task-Adapted Grader, Chat UX & Report Layout

**Session Intent:** Fix assistant grounding (visible tests, real test status, file status, no Turn-1 spoilers, non-empty retry), adapt grader criteria per `task_id` with decision autonomy scoring (`proactive` vs `guided_choice` vs `copied_spec` vs `delegated`), add ML target-encoding leakage test, upgrade chat UX (wider chat, multi-line user messages, full Markdown, animated thinking indicator, NeuroAdapter pill/modal sync), move & collapse «Путь решения» in reports, and push to `origin/R&D`.

## Changes Made
- `tasks/ml_leakage_cv/tests/test_validation.py`, `tasks/ml_leakage_cv/runner.py`, `tasks/*/task_spec.json`:
  - Added hidden test `test_no_target_encoding_leakage_from_future_validation_fold` (`expected_total = 13` when `include_hidden=True`).
  - Tightened `signals` regexes in all 3 `task_spec.json` files to stop false decision detection on innocent Turn-1 questions.
- `backend/assistant.py`, `backend/server.py`:
  - Fixed `strip_control_blocks(..., streaming=False)` so unclosed `<gate>{...}` headers never erase prose/code; improved `parse_gate()`.
  - Added `_is_pure_question_turn()` filter to `detect_decisions()` and implemented `analyze_decision_autonomy()` (`proactive` / `guided_choice` / `copied_spec` / `delegated`).
  - Strengthened Rule 1/3 (no Turn-1 diagnostic spoilers) and Rule 8 (file/test honesty); injected `СТАТУС ФАЙЛА`, `ВИДИМЫЕ ТЕСТЫ` (`get_task_visible_test_code`), and `СТАТУС ТЕСТОВ` (`lastTestResult` + `testsStale`).
  - Expanded chat history to 20 turns, set `max_tokens=16384` for `neuroadapter`, added 1-time non-empty stream retry, and emitted `event: thinking` SSE status updates.
  - Fixed `save_ai_config()` in `backend/server.py` so saving UI settings preserves existing `apiKey` and `neuroType` instead of overwriting the NeuroAdapter Bearer token with `"lm-studio"`.
- `backend/grader.py`:
  - Added `_get_task_domain_copy(task_id)` so `data_cleaning` never receives ML-leakage phrasing (`утечек`, `fit только на train`, `unseen`, `std==0`).
  - Integrated `analyze_decision_autonomy()` into `extract_telemetry()`, `GRADE_SYSTEM_PROMPT`, `G-D1b`/`G-D4` guardrails, `heuristic_fallback_metrics()`, and `build_metric_criteria()`.
  - Fixed `mentions_understanding` (no longer inflated by raw Q&A length), expanded `smoke_trap` (`data_quality < 75%`), fixed `diffs == 0` criterion consistency, and fixed `verdict` when `max_ax == min_ax`.
  - Expanded judge context (30 messages × 1600 chars, code 8000 chars), set `judge_max_tokens = 16384` for `neuroadapter` with 1 automatic JSON retry.
- `frontend/metrics-catalog.js`, `frontend/ai-client.js`, `frontend/enhancements.js`, `frontend/styles.css`, `frontend/index.html` (`?v=27`):
  - Fixed `data_cleaning` catalog difficulty (`Средняя`) & removed `Pandas`/`SettingWithCopy` from `testsWhat`; added per-task `hintsByTask`.
  - Added `onThinking`, `lastTestResult`, `testsStale`, and `150000ms` evaluate timeout in `ai-client.js`; fixed offline fallback diff-review wording.
  - Upgraded `fmtInline`/`fmtChatText` with full safe Markdown (`#`, `>`, `---`, tables, `<ol start="...">`, `<ul>`, inline code, links), `white-space: pre-wrap` user bubbles, taller auto-growing composer, wider center chat, animated `.ws-thinking-row` with timer, diff-review click tracking, `NeuroAdapter` option in `openLMStudioModal()` + `syncBackendConfig()` refresh, and moved «Путь решения» below «Навыки» in a collapsed-by-default `<details class="path-live-details">`.

## Verification Evidence
- **Syntax**: `node --check` on all 5 JS files + `py_compile` on all 5 Python files → exit `0`.
- **Deterministic Backend Invariants**: `ALL_BACKEND_INVARIANTS_OK` (exit `0`) — unclosed `<gate>` preserved, 0 false positives on pure Turn-1 questions, autonomy distinction (`proactive` vs `guided_choice` vs `copied_spec`), global target-encoding leak caught (`12/13`), zero ML-leakage text in `data_cleaning` criteria, `diffs=0` never marked `done`, `build_system_prompt` includes visible tests without `TestHiddenEvaluation`.
- **Live NeuroAdapter (`qwen3.6-35b-a3b-code`)**:
  - `LIVE_NEUROADAPTER_OK`: `ML Turn 1` (`thinking_ev=24`, `made=[]`, no spoiler), `ML Turn 2` (`thinking_ev=18`, `code_len=6208`), `DC Turn 1` (`thinking_ev=37`, `code_len=4529`), `DC Eval` (`Hybrid LLM Judge · qwen3.6-35b-a3b-code`, `12/13`).
  - `LIVE_AFTER_TOKEN_FIX`: `save_ai_config()` preserved Bearer token and `/api/ai/chat` returned `NeuroAdapter (qwen3.6-35b-a3b-code)`.
- **Browser E2E (`http://127.0.0.1:8765/index.html?v=27`)**:
  - Desktop `1440×900` & Mobile `390×844` (`0` console errors, `0` horizontal overflow): catalog shows `Средняя`, composer `64px` with `Shift+Enter` + `pre-wrap`, `.ws-thinking-row` animated `0с→20с`, Markdown rendered cleanly, `POST /api/ai/evaluate` `200 OK`, Report `1:2542` shows `Очистка датасета заказов`, «Работа с данными» without ML-leakage text, «Путь решения» below «Навыки» collapsed by default (`open=null`), and `Проверка ответа ИИ` consistent with `diffs=0`.
