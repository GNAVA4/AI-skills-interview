# Session 063 — 2026-12-23 — LeetCode-Style Task Attempt History (`?v=97`)

## Session Intent
Add a LeetCode-style «История решений» (past submissions history) button and interactive modal across the task condition (`2.2`), IDE workspace (`2.3`/`2.5`), attempt report (`2.4`), and personal results (`2.6`), backed by real DB queries with strict interview privacy isolation.

## What Changed
1. **Backend Task History API ([attempts.py](file:///c:/Users/rusla/Desktop/Фигма прототип/backend/attempts.py), [server.py](file:///c:/Users/rusla/Desktop/Фигма прототип/backend/server.py))**:
   - Added `_load_user_task_history(db, user_id, task_id, current_attempt_id)` returning all graded personal (`mode != 'interview'`) attempts for a task with chronological `attemptNumber` (`#1..#N`), `isBest`, `isCurrent`, score, tests, tokens, test runs, hints, and verdict (sorted newest-first).
   - Extended `GET /api/attempts/mine?taskId=<id>` to return `{ taskId, taskTitle, history, totalCount, bestScore }` in a single lightweight DB query (and enriched the full `/api/attempts/mine` list with `tokensTotal`, `testRunsUsed`, `hintsCount`).
   - Included `taskHistory` directly inside `GET /api/attempts/:id` for training/guided owners (zero extra HTTP round-trips when opening `2.4`).
   - Strictly excluded `interview` attempts from `taskHistory` so team-only interview scores stay private and candidates cannot inspect past solutions inside interview IDE (`3.5` / `1:4039`).
2. **Client Caching & API ([api-auth.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/api-auth.js))**:
   - Added `getTaskHistory(taskId)` with 20s TTL `taskHistoryCache` + `attemptDetailCache` for instant switching between past attempts inside the history modal, invalidated on `submitAttempt`, `reEvaluateAttempt`, `overrideAttemptEvaluation`, `resetDemoData`, and `logout`.
3. **LeetCode-Style History Modal & Triggers ([native-engines.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/native-engines.js), [native-dashboard.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/native-dashboard.js), [enhancements.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/enhancements.js), [native.css](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/css/native.css), [index.html](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/index.html))**:
   - Built shared `window.__TASK_HISTORY__.openTaskHistoryModal` with stats chips (total attempts, best score, score delta + clickable mini-bar sparkline), two-column submission list + live preview (`Код решения` with diff/code toggle & copy button, `Метрики` with per-axis `0..5` bars & comments), and footer actions («Загрузить код в редактор» in IDE, «Открыть полный отчёт →» / «Переключиться на этот отчёт →»).
   - Wired triggers on:
     - `2.2` Task condition (`#ns-cond-history-btn` with attempt count).
     - `2.3`/`2.5` IDE topbar (`#ns-ws-history-btn` with live count badge that updates on task switch; strictly omitted in `3.5` interview mode).
     - `2.4` Attempt report header (`#ns-rep-history` next to «Решить заново»).
     - `2.6` My results (`История (N)` pill button on tasks with ≥2 graded training attempts).
   - Fixed `injectAnnotatedCodeDiff` and `bindReportRetryButton` in `enhancements.js` to read `finalCode`/`starterCode`/`taskId` from `getViewingDbAttempt()` when viewing historical DB attempts on `2.4`.
   - Bumped cache query string to `?v=97`.
4. **Tests ([test_db_auth_security.py](file:///c:/Users/rusla/Desktop/Фигма прототип/benchmarks/test_db_auth_security.py))**:
   - Added `test_11_task_attempt_history_leetcode_style` verifying chronological numbering, `isBest`, `bestScore`, `taskHistory` + `isCurrent` in `GET /api/attempts/:id`, and interview privacy isolation.

## Verification Evidence
- `node --check` on `api-auth.js`, `native-engines.js`, `native-dashboard.js`, `enhancements.js` → **`JS_SYNTAX_OK` (exit 0)**.
- `python -m unittest benchmarks.test_db_auth_security -v` → **16/16 PASS** (`3.933s`), including `test_11_task_attempt_history_leetcode_style`.
- `python benchmarks/eval_calibration_v2.py --offline` → **14/14 PASS (`OVERALL: ALL PASS`)**.
- Local/Render live UI visual check pending user review (not committed/pushed yet unless requested).
