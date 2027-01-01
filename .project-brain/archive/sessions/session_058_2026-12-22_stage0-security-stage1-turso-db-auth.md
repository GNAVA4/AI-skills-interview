# Session 058 — 2026-12-22 — Full Production DB Audit + Stage 0 Security Fixes + Stage 1 Dual SQLite/Turso DB & Auth (`?v=92`)
← [Session 057](./session_057_2026-12-21_composer-cleanup-no-dup-hint-focus.md)

## Session Intent
Audit all frontend screens, client state, and backend routes for production DB readiness, then implement Stage 0 (P0 runner env sandboxing + audit bugfixes) and Stage 1 (dual SQLite/Turso `backend/db.py` with 15-table normalized schema, closed registration via platform/interview invite code, 2-role teams, isolated admin-demo showcase account, real `/api/profile`, admin-only `/api/ai/config`, and frontend auth/profile/logout wiring `?v=92`).

## What Actually Happened
1. **Comprehensive 3-angle Codebase Audit**:
   - Audited all 87 native screens, 35 overlays, 44 `DEFAULT_STATE` keys, all `fetch()` calls, and all backend/runner contracts; delivered full blueprint + ER diagram in `turso_db_architecture_audit.md`.
2. **Stage 0 — P0 Security & Bug Fixes**:
   - Created `tasks/sandbox.py` (`build_clean_env`, `run_sandboxed_python`, `MAX_CONCURRENT_TEST_RUNS=2`, POSIX `RLIMIT_CPU`/`RLIMIT_FSIZE`) and wired all 6 `tasks/*/runner.py` to eliminate parent `os.environ` secret leaks.
   - Fixed `backend/code_analyzer.py:30` (added `"wallet"` to `allowed_local_prefixes`), `frontend/ai-client.js:429-441` (forwarded `sessionMode`, `hintsTaken`, `attemptId`), `frontend/js/native-dashboard.js:959` (`TASK_LIST[0].checks`), and `_client_ip()` in `backend/server.py` (rightmost `X-Forwarded-For`).
3. **Stage 1 — Dual SQLite/Turso DB Layer + Closed Auth + Teams + Demo Admin (`?v=92`)**:
   - Created `backend/db.py`: zero-dependency dual transport (`LocalSqliteAdapter` with WAL/FK/RLock locally, `TursoHttpAdapter` over Hrana v2 `/v2/pipeline` Keep-Alive on Render), 15 normalized tables (`users`, `platform_invite_codes`, `auth_tokens`, `teams`, `team_memberships` with 2 roles `team_lead`/`member`, `rubric_profiles`, `candidates` `1:N` `invitations` → `attempts` + `attempt_blobs`/`attempt_messages`/`attempt_hints`/`attempt_evaluations`/`attempt_metric_scores`/`attempt_comments`), scrypt password hashing, system rubric presets, and isolated admin-demo showcase seeding (Morozov with 2 tasks demonstrating 1:N).
   - Created `backend/accounts.py` and updated `backend/auth.py` + `backend/server.py` + `render.yaml` + `.gitignore`:
     - Unified SPA + API auth (static frontend served cleanly; protected `/api/*` requires signed `HttpOnly` cookie validated against `users.session_version`).
     - Closed registration accepts either `PLATFORM_INVITE_CODE` / DB `platform_invite_codes` OR an active interview code (`K7-4FQ`) matching candidate email.
     - Added `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/invitations/preview`, `GET/POST/PATCH /api/profile` (with password rotation invalidating old sessions), `/api/teams`, `/api/teams/:id/members`, `/api/admin/invite-codes`, `/api/admin/demo/reset`.
     - Restricted `POST /api/ai/config` & `/api/ai/test-connection` to `is_admin == 1`; rate-limited `/api/workspace/run-tests` (`30/min`).
   - Created `frontend/js/api-auth.js` and wired `frontend/app.js`, `frontend/js/native-screens.js` (`1.1`, `1.3`, `1.4a`, `1.4b`, `3.3`), `frontend/js/native-dashboard.js` (`2.6`, `3.2`, `4.1`, `6.1`, real logout, demo vs clean empty states), and bumped `frontend/index.html` to `?v=92`.

## Decisions Made (with provenance)
| Decision | Options | Chosen because | Source |
|---|---|---|---|
| Cloud DB on Render Free | Turso vs Neon Postgres vs Supabase | Turso uses SQLite dialect matching local dev, zero pip deps via Hrana HTTP v2, no 30-day wipe or 7-day pause | `[user]` + `[external]` |
| Closed Registration | Platform code only vs Platform code + Interview code | Regular users register with owner's platform code; invited candidates can also register directly with their active interview code (`K7-4FQ`) | `[user]` |
| Team Roles & Visibility | 4 roles + employee practice tracking vs 2 roles (`team_lead`/`member`) + team candidates only | Simpler, clearer privacy: team lead manages team rubric profiles and sees all team candidates across 1:N tasks | `[user]` |
| Demo Data Policy | Always seeded vs Clean default + dedicated Admin-Demo showcase account | Clean real accounts see honest empty states; dedicated admin-demo account keeps isolated presentation data + reset button | `[user]` |

## What Works Now (with evidence)
- `node --check` on `frontend/ai-client.js`, `frontend/js/api-auth.js`, `frontend/js/native-screens.js`, `frontend/js/native-dashboard.js`, `frontend/app.js` → `ALL_JS_SYNTAX_OK` (exit `0`).
- `python -m unittest benchmarks.test_db_auth_security -v` → **10/10 PASS** (`2.137s`):
  - All 6 task runners scrub `TURSO_AUTH_TOKEN`/`LLM_API_TOKEN`/`AUTH_SECRET`.
  - `wallet` AST stdlib check passes.
  - `TursoHttpAdapter` verified against live in-memory Hrana v2 `/v2/pipeline` HTTP mock (execute + atomic batch).
  - Full HTTP E2E verified: unauth `401`, closed registration (`403` invalid code, `201` platform code, `201` interview code `DM-097A` with email match & `403` mismatch), non-admin `403` on `/api/ai/config` & `/api/admin/invite-codes`, 2-role team membership checks, password change `session_version` revocation (`401` on old cookie), single-use DB invite code exhaustion (`403`), demo reset, logout.
- All 6 task starters verified running in new sandbox (`ALL_6_STARTERS_RUN_IN_SANDBOX_OK`).
- `python benchmarks/eval_calibration_v2.py --offline` → `OVERALL: ALL PASS` (14/14 + extra invariants).

## Magic Values Introduced
- `MAX_CONCURRENT_TEST_RUNS = 2` (`tasks/sandbox.py`) — Render Free has 512 MB RAM / 0.1 vCPU; 2 concurrent runners avoid OOM spikes.
- `_MAX_FSIZE_BYTES = 10 MB` (`tasks/sandbox.py`) — prevents candidate code filling container disk.
- `SQLITE_BUSY_TIMEOUT_MS = 5000` (`backend/db.py`) — safe lock wait under `ThreadingHTTPServer`.
- `TURSO_HTTP_TIMEOUT_SEC = 15.0` (`backend/db.py`) — covers cold HTTPS RTT without hanging threads.
- `SCRYPT_N = 16384, R = 8, P = 1, DKLEN = 32` (`backend/db.py`) — OWASP interactive scrypt parameters (~30ms).
- `TEST_RUN_RATE_LIMIT_PER_MIN = 30` (`backend/auth.py`) — stops subprocess DoS while allowing normal coding cadence.
- `MIN_PASSWORD_LENGTH = 8` (`backend/accounts.py`) — matches existing frontend form contract.

## Files Changed
- `tasks/sandbox.py` (new), `tasks/*/runner.py` (6 files) — sandboxed env-free subprocess execution.
- `backend/code_analyzer.py` — added `"wallet"` local prefix.
- `backend/db.py` (new) — dual SQLite/Turso adapter, 15-table schema, presets & isolated demo-admin seed.
- `backend/accounts.py` (new) — closed registration, login, profile, 2-role teams, admin invite codes, invite preview.
- `backend/auth.py` — `uid`/`sv` session cookies, IP auth rate limit, test-run rate limit.
- `backend/server.py` — unified SPA/DB auth, `PATCH`/`DELETE`, new Stage 1 API routes, admin-only AI config, rightmost `X-Forwarded-For`.
- `frontend/js/api-auth.js` (new), `frontend/ai-client.js`, `frontend/app.js`, `frontend/js/native-screens.js`, `frontend/js/native-dashboard.js`, `frontend/index.html` (`?v=92`).
- `benchmarks/test_db_auth_security.py` (new), `render.yaml`, `.gitignore`.

## Bugs Found → [bug_2026-12-22_runner-env-secret-leak-and-aiclient-hints-drop.md](../bugs/bug_2026-12-22_runner-env-secret-leak-and-aiclient-hints-drop.md) | ADRs → [adr_007_turso-sqlite-db-closed-auth-and-1-to-n-schema.md](../decisions/adr_007_turso-sqlite-db-closed-auth-and-1-to-n-schema.md)

## End State
Stage 0 + Stage 1 complete and verified with unit/HTTP/security tests. Ready for Stage 2 (real `4.2` → `3.2` → `4.1` 1:N candidates & invitations + `5.3` team rubric profiles in Turso) and Render live Turso smoke test once user configures `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `PLATFORM_INVITE_CODE`.

## Session Intent Check
Achieved 100%. Next steps: Stage 2 (1:N invitations, candidates list with task filter, team rubric profiles), Stage 3 (server-recorded attempts & cross-account reports), Stage 4 (decisions, comments, dynamic `4.5`, team management UI).
