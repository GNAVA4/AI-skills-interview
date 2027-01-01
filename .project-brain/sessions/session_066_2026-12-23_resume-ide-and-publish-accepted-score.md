# Session 066 — 2026-12-23 — Resume Interview Direct to IDE & Publish Accepted Score to Candidate (`?v=99`)

## Session Intent
Fix `3.2 Приглашения` «Продолжить» routing so already-started interviews open IDE (`1:4039`) directly instead of the rules screen (`1:3442`), and publish accepted interview scores and reports (`invitations.status == 'accepted_hire'`) to the candidate while keeping pre-decision scores and internal team comments strictly private.

## What Changed
1. **Direct IDE Resume in `3.2 Приглашения` ([native-dashboard.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/native-dashboard.js))**:
   - Clicking «Продолжить» on an active invitation (`inv.status === "solving"`) now navigates directly to `1:4039` (IDE), skipping `1:3442` («Правила перед стартом»). Unstarted invitations (`invited`/`accepted`) still open `1:3442`.
2. **Publish Accepted Interview Evaluation to Candidate ([attempts.py](file:///c:/Users/rusla/Desktop/Фигма прототип/backend/attempts.py), [hiring.py](file:///c:/Users/rusla/Desktop/Фигма прототип/backend/hiring.py), [native-dashboard.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/native-dashboard.js), [native-engines.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/native-engines.js), [index.html](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/index.html))**:
   - `GET /api/attempts/mine` & `GET /api/invitations/mine`: expose `score` and `resultPublished: true` ONLY once `invitations.status == 'accepted_hire'` (strictly `None` before team lead accepts or if reopened).
   - `GET /api/attempts/:id`: once `accepted_hire`, candidate owner receives full `evaluation`, `metricScores`, `blob`, and `messages` (`resultPublished: true`, `restricted: false`), while internal team `comments` remain strictly omitted (`is_team_reviewer == False`).
   - `2.6 Мои результаты` & `3.2 Приглашения → Сданы`: display green `Принято командой` badge + numeric score and open the full report (`1:2542`) on click.
   - `2.7` (`114:12321`): shows «Оценка принята командой» + score card + «Открыть подробный разбор →» if opened with an accepted submission.
   - `2.4` (`1:2542`): when candidate views their published interview report, shows «Оценка собеседования», team name, `✓ Принято командой` pill, «Потренироваться» button, and hides «Настроить метрики (ИИ)».
   - Bumped `native-dashboard.js` and `native-engines.js` to `?v=99`.
3. **Tests ([test_db_auth_security.py](file:///c:/Users/rusla/Desktop/Фигма прототип/benchmarks/test_db_auth_security.py))**:
   - Extended `test_09_stage4_decisions_locking_comments_overrides_and_comparison` to assert that after `accepted_hire`, candidate sees score & full evaluation in `/api/attempts/mine`, `/api/invitations/mine`, and `/api/attempts/:id` WITHOUT `comments`, and after `reopen` the attempt reverts to `restricted: True` / `score: None`.

## Verification Evidence
- `node --check frontend/js/native-dashboard.js` & `frontend/js/native-engines.js` → **`JS_SYNTAX_OK`** (exit `0`).
- `python -m unittest benchmarks.test_db_auth_security -v` → **16/16 PASS** (`4.046s`).
- `python benchmarks/eval_calibration_v2.py --offline` → **14/14 PASS (`OVERALL: ALL PASS`)**.
