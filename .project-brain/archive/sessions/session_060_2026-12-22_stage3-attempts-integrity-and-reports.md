# Session 060 — Stage 3: Server-Recorded Attempts, Interview Integrity & Cross-Account Reports (`?v=94`)

- **Date**: 2026-12-22
- **Session Intent**: Implement Stage 3 end-to-end — server-recorded `attempts` (`start`/`draft`/`hints`/`comprehension-start`/`submit`), interview integrity enforcement (`deadline_at`, `test_runs_used` vs `test_run_limit`, `attempt_messages`, Q&A chat lock `409`, team-only interview report privacy), and real cross-account reports (`2.1`, `2.3`/`3.5`, `3.6`, `2.4`, `2.6`, `4.3` with 1:N candidate task switcher).

## Changes Made
1. **Backend (`backend/attempts.py`, `backend/server.py`)**:
   - Created `backend/attempts.py` with full lifecycle + anti-tampering integrity:
     - `POST /api/attempts/start`: creates/resumes `training`/`guided` attempts or single-attempt `interview` attempts (sets `started_at`, `deadline_at`, `invitations.status = 'solving'`, never resets deadline on resume).
     - `PATCH /api/attempts/:id/draft`: debounced IDE autosave (`current_code`, `log_json`, monotonic UI telemetry flags).
     - `POST /api/attempts/:id/hints`: server-recorded L1–L3 hints with authoritative `HINT_LEVEL_PENALTIES`; strictly `403` in `interview` mode.
     - `POST /api/attempts/:id/comprehension-start`: transitions attempt to `status = 'comprehension'` and returns task public `comprehensionQuestions` (without rubrics); immediately **locks `POST /api/ai/chat` with `409`**.
     - `POST /api/attempts/:id/submit` (and `POST /api/ai/evaluate` with `attemptId`): grades using server-authoritative `attempt_messages`, `test_runs_used`, `tokens`, `attempt_hints`, and frozen `invitations.rubric_snapshot_json`; persists `attempt_blobs`, `attempt_evaluations`, and normalized `attempt_metric_scores`; updates `invitations.status = 'submitted'`; hides team-only score/evaluation from candidate on interview mode.
     - `GET /api/attempts/mine`: lists personal attempts (hiding team-only interview scores), per-task `taskStatuses` for `2.1`, and aggregated `skillAverages` from `attempt_metric_scores` for `2.6`.
     - `GET /api/attempts/:id`: strict RBAC/IDOR (`403` for outsiders, restricted view for candidates after interview submit, full report + `comments` + 1:N `siblingAttempts` for team reviewers).
   - Wired `attemptId` hooks in `backend/server.py` for `/api/workspace/run-tests` (`test_runs_used`, `429` on `test_run_limit`), `/api/ai/chat` (`409` chat lock, `403` when `ai_allowed=0`, authoritative DB history + `attempt_messages` + token recording), and `/api/ai/evaluate`.
   - Justified operational constants in `backend/attempts.py`: `MAX_DRAFT_CODE_CHARS=250_000`, `MAX_LOG_ENTRIES=200`, `MAX_CHAT_TEXT_CHARS=32_000`, `MAX_QA_ANSWER_CHARS=8_000`.
2. **Frontend (`?v=94`)**:
   - `frontend/js/api-auth.js`: added Stage 3 attempt API methods + `activeAttempt` / `viewingAttemptId` / `viewingAttemptData` / `lastSubmissionInfo` state helpers.
   - `frontend/ai-client.js`: forwards `attemptId` on `/api/ai/chat`, `/api/workspace/run-tests`, `/api/ai/evaluate` and propagates HTTP `409`/`429`/`403` server guards cleanly.
   - `frontend/js/native-dashboard.js`: wired `2.1` live solved/in-progress badges, `2.6` live attempts + real `skillAverages`, `2.7`/`3.7` dynamic submission status, `3.4` real `POST /api/attempts/start`, `3.6` dynamic task Q&A + chat lock + real `POST /api/attempts/:id/submit` (replaced hardcoded `orders_dedupe` Q&A), and `4.1` clicking «Отчёт» sets `viewingAttemptId` for `4.3`.
   - `frontend/js/native-engines.js`: `renderReport` (`2.4` & `4.3`) fetches `GET /api/attempts/:id`, renders real candidate/task metadata, real DB path steps, and a **1:N Candidate Task Switcher** bar when `siblingAttempts.length > 1`.
   - `frontend/enhancements.js`: hydrated IDE workspace (`enhanceWorkspace`) from server attempts, synced interview countdown timer to `deadlineAt`, wired debounced draft autosave, server `testRunLimit` counter (`X / Y`), server hints unlock, `1:4128` interview submit modal → `comprehension-start` → `1:3559`, and updated `getEffectiveReport`, `injectReportTranscriptCard`, `injectCodeBehaviorCard`, `buildReport24CodePanel` to render real DB attempt data.
   - `frontend/index.html`: bumped asset cache-busting query strings to `?v=94`.
3. **Tests (`benchmarks/test_db_auth_security.py`)**:
   - Added `test_07_stage3_cross_account_interview_integrity_and_reports` (full Recruiter A ↔ Candidate B cross-account flow, 1:N 2-task switcher, `403` hints, `429` test run limit, `409` Q&A chat lock, tampering resistance on `runs`/`sessionMode`/`messages`, candidate privacy guard, outsider `403` IDOR).
   - Added `test_08_stage3_training_attempt_hints_and_my_results` (training start, server-enforced L1 hint penalty `4`, `/api/ai/evaluate` persistence, `2.6`/`2.1` `GET /api/attempts/mine`, `2.4` `GET /api/attempts/:id`).

## Verification Evidence
- `node --check frontend/ai-client.js frontend/js/api-auth.js frontend/enhancements.js frontend/js/native-dashboard.js frontend/js/native-engines.js` → `STAGE3_JS_SYNTAX_OK` (exit 0).
- `python -m unittest benchmarks.test_db_auth_security -v` → **13/13 PASS** in `3.460s` (`OK`).
- `python benchmarks/eval_calibration_v2.py --offline` → **14/14 PASS** (`OVERALL: ALL PASS`).

## Next
- Stage 4: Hiring decisions (`accepted_hire`/`rejected` with `is_locked`), persisted `attempt_comments` (unifying duplicate `4.3` sidebar), AI re-eval & manual overrides (`114:12554`), dynamic `4.5` comparison from `attempt_metric_scores`, and team roster UI (`team_lead` / `member`).
