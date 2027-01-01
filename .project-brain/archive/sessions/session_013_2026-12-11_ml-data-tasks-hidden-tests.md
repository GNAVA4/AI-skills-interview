# Session 013 — 2026-12-11 — 31-Metric Audit + 2 ML/Data Tasks (Smoke/Hidden Tests & Post-Submit Q&A)
← [session_012](./session_012_2026-12-11_access-code-login.md)

## Session Intent
Audit the 31 catalog metrics vs implemented grader axes, discuss visible vs hidden test design, and create 2 runnable pure-Python ML & Data Analysis tasks (`ml_leakage_cv`, `data_cleaning`) with two-tier smoke/hidden test suites, post-submission code comprehension questions, and full backend + UI multi-task wiring.

## What actually happened
1. **31-Metric Catalog Audit**: Mapped all 31 metrics in `frontend/metrics-catalog.js` against `backend/grader.py` (6 implemented axes, 6 partially reflected as telemetry sub-signals, 19 UI-only).
2. **Created `tasks/ml_leakage_cv/` (`debug_existing`, pure Python stdlib)**:
   - `ml/validation.py`: churn scoring pipeline with 3 realistic ML bugs (target leakage `post_churn_refund`, global scaler/target-encoding fit before split, random shuffle instead of temporal expanding-window CV).
   - `tests/test_validation.py` + `runner.py`: 3 visible smoke/symptom tests during coding + 9 hidden evaluation tests on submission (12 total), verifying leakage invariance, chronological ordering, unseen categories, zero-variance features, honest ROC-AUC, and input immutability.
   - `task_spec.json`: 3 required + 1 optional gating decisions, task-specific telemetry keywords, and 2 post-submission comprehension questions.
3. **Created `tasks/data_cleaning/` (`greenfield_code`, pure Python stdlib)**:
   - `analytics/cleaner.py`: greenfield starter for raw transaction cleaning, Data Quality report, and segment statistics.
   - `tests/test_cleaner.py` + `runner.py`: 3 visible contract smoke tests during coding + 10 hidden evaluation tests on submission (13 total), verifying dirty amount parsing, non-positive/invalid/future dates, `tx_id` dedup, IQR upper outlier filtering, row conservation invariant, `median`/`p95` accuracy, and immutability.
   - `task_spec.json`: 3 required + 1 optional gating decisions, telemetry keywords, and 2 post-submission comprehension questions.
4. **Multi-Task Registry & Backend Wiring**:
   - Added `tasks/registry.py` (`list_runnable_tasks`, `get_task_payload`, `run_task_tests` with `include_hidden`, stripping `TestHiddenEvaluation` from browser-visible test file).
   - Updated `tasks/orders_dedupe/task_spec.json` with additive `telemetrySignals` and `comprehensionQuestions`.
   - Updated `backend/assistant.py`, `backend/grader.py`, and `backend/server.py` (`GET /api/tasks`, `GET /api/task/starter?taskId=...`, smoke-only `/api/workspace/run-tests`, full visible+hidden `/api/ai/evaluate` with `comprehensionAnswers` passed to LLM judge).
5. **Frontend Integration (`?v=19`)**:
   - Updated `frontend/ai-client.js` (`fetchTasksList`, `fetchTaskStarter`, `taskId` & `comprehensionAnswers` payloads).
   - Updated `frontend/enhancements.js`: workspace task switcher (`#ws-task-select`), catalog row click binding for all 3 runnable tasks, `openComprehensionModal()` before submission, visible vs hidden test grouping in `2.4` Code Behavior card, and comprehension Q&A summary card in `2.4`.
   - Bumped `frontend/index.html` to `?v=19`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Pure Python stdlib for ML & Data Analysis tasks | Require numpy/pandas/sklearn vs pure stdlib | Workspace & Render Free have zero pip packages (`Python 3.14.3`, `[]` ML libs); stdlib runs fast & deterministically everywhere | `[inferred]` |
| Two-tier testing (3 visible smoke + 9–10 hidden eval tests) | All tests visible vs 0 visible vs smoke+hidden | Prevents test-driven gaming while preserving API contract feedback; hidden tests give objective signal for «Проверка ответа ИИ» and «Граничные случаи» | `[user]` + `[inferred]` |

## What we tried that didn't work
- Initial `test_validation.py` / `test_cleaner.py` docstrings mentioned `TestHiddenEvaluation` at the top of the file, which tripped our zero-leak assertion in `verify_http_multitask.py`. Fixed by keeping module docstrings clean and generic.

## What works now (with evidence)
- `verify_tasks.py`:
  - `orders_dedupe` starter: `6/12` visible, `6/12` full.
  - `ml_leakage_cv`: starter `2/3` visible / `7/12` full; GOLD solution `3/3` visible / `12/12` full (`9/9` hidden).
  - `data_cleaning`: starter `0/3` visible / `0/13` full; GOLD solution `3/3` visible / `13/13` full (`10/10` hidden).
  - `grade_attempt_with_llm(..., use_llm=False)` on `ml_leakage_cv` GOLD + `comprehensionAnswers`: `score=100, tests=12/12, hidden=9/9`.
- `verify_http_multitask.py`: `HTTP_MULTITASK_E2E_PASS!` — verified `/api/tasks`, `/api/task/starter?taskId=...` (zero hidden-test leak), smoke-only `/api/workspace/run-tests`, full visible+hidden `/api/ai/evaluate`, and `?v=19` static serving.
- `node --check frontend/ai-client.js; node --check frontend/enhancements.js`: exit code `0`.

## Files changed
- `tasks/__init__.py`, `tasks/registry.py` — multi-task registry & hidden-test isolation
- `tasks/ml_leakage_cv/*` — ML data leakage & temporal CV task (`ml/validation.py`, `tests/test_validation.py`, `runner.py`, `task_spec.json`)
- `tasks/data_cleaning/*` — Data cleaning & DQ report task (`analytics/cleaner.py`, `tests/test_cleaner.py`, `runner.py`, `task_spec.json`)
- `tasks/orders_dedupe/task_spec.json` — added `title`, `track`, `difficulty`, `telemetrySignals`, `comprehensionQuestions`
- `backend/assistant.py`, `backend/grader.py`, `backend/server.py` — multi-task routing, task-specific telemetry signals, hidden tests at eval, comprehension Q&A grading
- `frontend/ai-client.js`, `frontend/enhancements.js`, `frontend/index.html` — task switcher, comprehension modal, visible/hidden report grouping, `?v=19`

## Magic values introduced
- `ml_leakage_cv` runner `timeout_sec = 8.0` (pure-Python logistic regression across 3 folds × 12 tests runs in <0.5s; 8s leaves ample headroom on Render Free CPU).
- `comprehensionAnswers` minimum substantive length `12` chars in `grader.py` — avoids counting `"ок"` / `"не знаю"` as a substantive answer.

## Bugs found → none | Insights → none | ADRs → none

## End state
All 3 runnable tasks (`orders_dedupe`, `ml_leakage_cv`, `data_cleaning`) are wired end-to-end across backend and frontend, verified via automated Python/HTTP/JS checks. Uncommitted on branch `"R&D"`. Ready for metrics redesign/calibration next.

## Session Intent check
Achieved 100%.
