# ADR 007: Dual SQLite/Turso DB Layer, Closed Registration, 2-Role Teams & 1:N Candidate Schema
_Date: 2026-12-22 session 058 | Status: active | Supersedes: auth whitelist-only parts of ADR 005_

## Context
The platform deployed on Render Free (`render.yaml`) relied on `localStorage` and static mocks for accounts, invitations, candidates, rubric profiles, and reports, with an env-only email gate (`ALLOWED_EMAILS`/`ALLOWED_USERS`). Render Free containers have an ephemeral filesystem (local SQLite files vanish on redeploy/sleep) and Render Managed Postgres Free deletes databases after 30 days. The user wants a real production-ready multi-account backend with:
- Lightweight persistent DB on Render Free (**Turso**),
- Closed registration via a platform invite code known to the owner (plus allowing invited candidates to sign up directly via their active interview code `K7-4FQ`),
- Zero hardcoded demo data by default, except on a dedicated isolated admin-demo showcase account,
- Persistent team rubric profiles and 1:N Candidate ↔ Multiple Tasks tracking with filters,
- Two clean team roles (`team_lead` and `member`), where team leads see all candidates who solved tasks for their team (not personal practice of team members).

## Decision
1. **Dual zero-dependency DB transport (`backend/db.py`)**: `[user]` + `[inferred]`
   - Local dev: stdlib `sqlite3` (`data/app.db`, WAL mode, `PRAGMA foreign_keys=ON`, `busy_timeout=5000`, thread-local connections + write `RLock`).
   - Render cloud: **Turso Hrana HTTP v2** (`POST https://<db>-<org>.turso.io/v2/pipeline`, Bearer token, persistent `http.client.HTTPSConnection` Keep-Alive, atomic `batch` transactions with conditional `ROLLBACK`), keeping `buildCommand: ""` (zero third-party pip deps) and identical SQLite SQL dialect.
2. **15-table normalized schema (`backend/db.py`)**: `[inferred]`
   - Auth & Access: `users` (`scrypt` password hashes, `session_version` for instant revocation, `is_admin`, `is_demo`), `platform_invite_codes`, `auth_tokens`.
   - Teams & Rubrics: `teams` (`is_demo`), `team_memberships` (`role IN ('team_lead', 'member')`), `rubric_profiles` (team-owned + system presets).
   - 1:N Hiring CRM: `candidates` (`UNIQUE(team_id, email)`, auto `candidate_code` `K-101`) → `1:N` `invitations` (1 row = 1 assigned task + frozen `rubric_snapshot_json` + unique `invite_code`) → `attempts` (lean summary row for low Turso HTTPS bandwidth) + `1:1` `attempt_blobs` + `1:N` `attempt_messages`, `attempt_hints`, `attempt_evaluations` (versioned + `is_locked`), `attempt_metric_scores` (normalized for fast SQL analytics & dynamic comparison), `attempt_comments`.
3. **Closed registration & RBAC (`backend/accounts.py`, `backend/server.py`)**: `[user]`
   - Registration requires EITHER a platform invite code (`PLATFORM_INVITE_CODE` env var or active `platform_invite_codes` DB row) OR an active interview code (`invitations.invite_code` matching candidate email).
   - `POST /api/ai/config` and `POST /api/ai/test-connection` restricted strictly to `is_admin == 1`.
   - Dedicated isolated `demo_team` seeded for the configured `DEMO_ADMIN_EMAIL`/`DEMO_ADMIN_PASSWORD` showcase account (normal accounts start clean with empty states).
4. **Subprocess runner sandboxing (`tasks/sandbox.py`)**: `[inferred]`
   - All 6 `tasks/*/runner.py` invoke `run_sandboxed_python()` with scrubbed `env` (zero parent secrets), `MAX_CONCURRENT_TEST_RUNS = 2`, and POSIX `RLIMIT_CPU`/`RLIMIT_FSIZE`.

## Consequences
- ✅ Zero third-party Python dependencies maintained; instant deploys on Render Free; Turso persists permanently across Render sleep/redeploys.
- ✅ Eliminates P0 secret exfiltration via candidate code (`os.environ`) and non-admin global LLM provider hijacking.
- ✅ Ready for Stage 2 (real `4.2` → `3.2` → `4.1` 1:N invitations/candidates & `5.3` team rubric profiles) and Stage 3 (server-recorded attempts/reports) with zero schema rewrites.

## Confidence
HIGH — verified by `benchmarks/test_db_auth_security.py` (10/10 PASS including live mock Turso `/v2/pipeline` server, 6-runner env-scrubbing security probe, closed registration, RBAC, password revocation), all 6 task starters in sandbox, `eval_calibration_v2.py --offline` (ALL PASS), and `node --check` on all edited JS files.
