# Session 012 — 2026-12-11 — Add Email + Per-User Access Code Login Mode (`ALLOWED_USERS`, `ca83d10`)
← [session_011](./session_011_2026-12-11_brevo-https-email-api.md)

## Session Intent
Implement Variant 2 (`email + personal access code` via `ALLOWED_USERS` env var) in `backend/auth.py` and `backend/server.py` so invited users can log in on Render Free without any external email provider or phone verification, verify it, and push to `origin/R&D`.

## What actually happened
1. Added `get_allowed_users()`, `is_access_code_mode()`, `verify_access_code()` (constant-time `hmac.compare_digest` + per-IP rate limit), `ACCESS_CODE_LOGIN_HTML`, and `get_login_page_html()` in `backend/auth.py`.
2. Added `POST /auth/login-code` in `backend/server.py` and wired `GET /auth/login` to auto-select the access-code form whenever `ALLOWED_USERS` is set (while keeping OTP mode if only `ALLOWED_EMAILS` is used).
3. Verified all 6 cases (`ACCESS_CODE_AUTH_VERIFIED_OK`): form auto-switch, `302`/`401` unauth gate, `401` wrong code & unknown email, `200` + `HttpOnly` signed cookie on valid login, authenticated `/` + `/api/ai/config`, and immediate revocation when removed from `ALLOWED_USERS`.
4. Committed as `ca83d10` and pushed to `origin/R&D`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Use `ALLOWED_USERS='email:code,...'` login mode on Render Free | Brevo (requires phone verify) vs Google Apps Script vs `ALLOWED_USERS` | Zero external services, zero phone verification, instant revocation via Render env var | `[user]` |

## What we tried that didn't work
- Brevo free account required phone verification before sending transactional emails — user opted for `ALLOWED_USERS` access-code login instead.

## What works now (with evidence)
- Automated HTTP verification: `ACCESS_CODE_AUTH_VERIFIED_OK` (6 assertions passed).
- Commit `ca83d10` pushed to `origin/R&D`.

## Files changed
- `backend/auth.py` — added `ALLOWED_USERS` parser, `verify_access_code()`, `ACCESS_CODE_LOGIN_HTML`, `get_login_page_html()`
- `backend/server.py` — added `POST /auth/login-code` and dynamic `/auth/login` page selection
- `.project-brain/*` — updated session 012 memory (gitignored)

## Magic values introduced
- _(none — reuses existing `OTP_IP_MAX_REQUESTS=10` / `OTP_IP_WINDOW_SECONDS=600` rate limit)_

## Bugs found → none | Insights → none | ADRs → none

## End state
Branch `"R&D"` is synced with `origin/R&D` at `ca83d10`. Render auto-deploys; user sets `ALLOWED_USERS` and fixes `LLM_API_URL` in Render Environment.

## Session Intent check
Achieved 100%.
