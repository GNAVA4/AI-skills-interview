# Session 059 — 2026-12-22 — Stage 2: Live 3.2 Invitations, 1:N Candidates + Task Filter (4.1/4.2), Team Rubric Profiles (5.3) (`?v=93`)
← [Session 058](./session_058_2026-12-22_stage0-security-stage1-turso-db-auth.md)

## Session Intent
Fix the user-reported bug where an invited candidate (`guseva@demo.local`) saw sidebar badge `1` on «Приглашения» (`3.2`) but an empty list inside, and complete Stage 2: live DB-backed candidate invitations (`3.2`/`3.4`), recruiter invite wizard (`4.2`), 1:N candidates list with task filter (`4.1`), and team rubric profiles CRUD (`5.3`) (`?v=93`).

## What Actually Happened
1. **Backend (`backend/hiring.py`, `backend/server.py`)**:
   - Added `GET /api/invitations/mine` (joins `invitations` + `candidates` + `teams` + `attempts`, splits into `pending`/`done` and syncs badge count).
   - Added `POST /api/invitations/accept` (claim invite code for signed-in user with email ownership check).
   - Added `POST /api/invitations` (1:N candidate upsert by `UNIQUE(team_id, email)`, auto `K-101+` candidate code, auto-link to existing `users`, unique short invite code like `K7-4FQ`, frozen `rubric_snapshot_json`) and `POST /api/invitations/:id/remind`.
   - Added `GET /api/candidates` (true 1:N grouping of invitations per candidate, `taskId` filter, `status` filter, search `q`, `availableTasks` for dropdown, strict team-membership IDOR check).
   - Added `GET/POST /api/rubric-profiles`, `PATCH/DELETE /api/rubric-profiles/:id` (team profiles + system presets, 100%-sum validation, team membership/role checks).
2. **Frontend (`?v=93`)**:
   - Extended `frontend/js/api-auth.js` with Stage 2 API helpers and `activeInvitation` state.
   - Wired `3.2 Приглашения` (`native-dashboard.js`) to live `GET /api/invitations/mine` + `POST /api/invitations/accept` (directly fixing the empty-list bug for invited users!).
   - Wired `3.4 Правила перед стартом` (`native-dashboard.js`) and `3.3` (`native-screens.js`) to display the real active invitation's task, team, time limit, test runs, and AI setting.
   - Wired `4.1 Кандидаты` (`native-dashboard.js`) to live `GET /api/candidates` with Task filter dropdown (`#ns-c-task`), 1:N summary + per-task sub-rows when a candidate has 2+ tasks, copyable invite codes, and live remind.
   - Wired `4.2 Мастер приглашения` (`native-dashboard.js`) to the 6 runnable tasks and real `POST /api/invitations`.
   - Wired `5.3 Конструктор оценки` (`native-engines.js`) to live `GET/POST/PATCH /api/rubric-profiles`.

## Verification Evidence
- `node --check` on `api-auth.js`, `native-screens.js`, `native-dashboard.js`, `native-engines.js` → `STAGE2_JS_SYNTAX_OK` (exit `0`).
- `python -m unittest benchmarks.test_db_auth_security -v` → **11/11 PASS** (`2.258s`), including `test_06_stage2_invitations_1_to_n_and_rubric_profiles`:
  - `guseva@demo.local` sees her pending `DM-097A` (`ml_leakage_cv`) in `GET /api/invitations/mine`.
  - Recruiter Olga creates & updates a team rubric profile, invites Pavel to 2 different tasks (`orders_dedupe` + `django_prod_500`) under 1 candidate card (`1:N`), filters `GET /api/candidates?taskId=django_prod_500`, Pavel sees BOTH invitations on his own account in `GET /api/invitations/mine`, cross-team IDOR returns `403`.
- Local server restarted cleanly with Stage 2 API; changes committed and pushed to `origin/main`.

## End State
Stage 0 + Stage 1 + Stage 2 complete and verified. Ready for Stage 3 (server-recorded attempts, server-side interview integrity, and real cross-account reports in `4.3` / `2.4` / `2.6`).
