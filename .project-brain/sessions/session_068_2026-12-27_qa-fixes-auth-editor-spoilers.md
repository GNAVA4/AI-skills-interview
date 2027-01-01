# Session 068 — 2026-12-27 — 6 User QA Fixes (IDE History, Email Validation, Login Rate-Limit, Status Colors, Code Editor & Task Spoilers)
← [session_067_2026-12-27_switch-to-qwen4.md](./session_067_2026-12-27_switch-to-qwen4.md)

## Session Intent
Fix all 6 user-reported QA bugs: remove «История» button from IDE workspace, enforce strict email validation on registration Step 1, fix login rate-limit 429 race condition, make `4.1` candidate status colors distinct, fix code editor cursor/selection alignment and add explicit saving (`Ctrl+S` + button), and strip all `# БАГ`/solution spoiler comments from task starter files.

## What actually happened
1. **IDE «История» button removed** (`frontend/js/native-engines.js`): deleted `#ns-ws-history-btn` and its event wiring from `renderWorkspace()` (kept history modal on `2.2` / `2.4` / `2.6`).
2. **Strict email validation on Step 1 & all auth forms** (`frontend/js/native-screens.js`, `backend/accounts.py`, `backend/auth.py`): unified regex `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` across frontend and backend so dotless addresses like `jopa@mail` or 1-char TLDs like `a@b.c` fail immediately on Step 1 instead of passing to Step 2. Also validates `fullName.length >= 2` on Step 1.
3. **Login rate-limit & double-submit race fixed** (`backend/auth.py`, `backend/server.py`, `frontend/js/native-screens.js`):
   - Root cause: `check_auth_ip_rate_limit()` shared a single 10-request IP bucket across `/api/auth/register` + `/api/auth/login` (counting successful logins and 400 validation errors too), and `#ns-login-email` lacked an `inFlight` guard against double Enter submit — so request #10 succeeded (setting `Set-Cookie`) while duplicate request #11 returned 429 on screen!
   - Fix: separated `_LOGIN_FAIL_HITS` keyed by `ip:email`, recording ONLY actual `401` wrong-password failures and clearing on `200` success; added `inFlight` guards on login/register/accept-invite forms.
4. **Distinct candidate status pills in `4.1`** (`frontend/js/native-dashboard.js`, `frontend/css/native.css`): upgraded `.ns-dot-status` to 5 clearly distinct color-coded tinted pills with dark-theme support (`waiting` amber/orange, `accepted` emerald green, `solving` royal blue, `invited` slate gray, `rejected` crimson red).
5. **Code editor alignment + explicit editing/saving** (`frontend/code-view.js`, `frontend/styles.css`, `frontend/enhancements.js`):
   - Root cause of cursor/selection offset: `<code class="cv-ed-code">` inside `<pre class="cv-ed-pre">` had no `font-family: inherit`, so Chromium applied UA `code { font-family: monospace }` with different font metrics/size than `<textarea class="cv-ed-ta">` (`IBM Plex Mono 12.5px`), plus bold/italic token weights and `<pre>` scrollbar mismatch.
   - Fix: locked `.cv-ed-pre`, `.cv-ed-code`, `.cv-ed-ta`, and `.cv-ed-gutter` to identical integer metrics (`IBM Plex Mono`, `13px/20px`, `font-weight: 400`, `font-style: normal`, ligatures off, `overflow: hidden` on `<pre>`, `outline: none` on `.cv-ed-ta:focus-visible`, `-webkit-text-fill-color: transparent` on `::selection`).
   - Added explicit **«Сохранить»** (`Ctrl+S` / `Cmd+S`) button + live `Сохранено / Не сохранено / Сохраняем…` badge + immediate `flushDraftSaveNow()` on click/Ctrl+S/blur + `Enter` auto-indent & `Shift+Tab` unindent.
6. **Removed all task code spoilers** (`tasks/demand_forecast/analytics/demand_forecast.py`, `tasks/wallet_concurrency/wallet/operations.py`, `tasks/django_prod_500/billing/views.py`, `models.py`, `migrations/0014_add_status_reason.py`): stripped every `# БАГ 1..6` comment and root-cause/fix spoiler from starter code and docstrings while preserving exact API contracts and buggy starter logic.
7. Bumped frontend cache-busting query versions to `?v=101` in `frontend/index.html`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Key login failures by `client_ip:email` and count `401` only | Global IP counter vs per-`ip:email` failed-only counter | Prevents registration retries, 400 typos, or successful logins from triggering false 429 lockouts while preserving brute-force protection (10 failed attempts / 10 min) | `[inferred]` |
| Keep bold/italic off inside `.cv-ed-code` editable overlay | Keep bold keywords vs uniform weight 400 in editable `<pre><code>` | Guarantees pixel-exact horizontal & vertical cursor/selection alignment between `<textarea>` and `<pre><code>` across browsers | `[inferred]` |

## What works now (with evidence)
- `python -m unittest benchmarks/test_db_auth_security.py -v` → **16/16 OK** (`3.906s`).
- `node --check` on `code-view.js`, `enhancements.js`, `native-screens.js`, `native-dashboard.js`, `native-engines.js` → **ALL_JS_SYNTAX: PASS**.
- All 6 runnable task runners verified against updated starter code (`orders_dedupe` 6/12, `ml_leakage_cv` 2/3, `data_cleaning` 0/3, `django_prod_500` 2/3, `wallet_concurrency` 4/4 smoke, `demand_forecast` 3/3 smoke) + zero `# БАГ` comments.
- Verified `is_login_rate_limited` / `record_login_failure` / `clear_login_failures` (`LOGIN_RATE_LIMIT_LOGIC: PASS`) and strict `_EMAIL_RE` (`jopa@mail` / `a@b.c` rejected, `user@mail.ru` / `demo@demo.local` accepted — `STRICT_EMAIL_REGEX: PASS`).

## Files changed
- `backend/auth.py` — strict `_EMAIL_RE`, separate `_LOGIN_FAIL_HITS` helpers (`is_login_rate_limited`, `record_login_failure`, `clear_login_failures`).
- `backend/accounts.py` — strict `_EMAIL_RE` (`\.[^@\s]{2,}$`).
- `backend/server.py` — `/api/auth/login` uses failed-only rate-limit tracking + clears on `200`.
- `frontend/js/native-engines.js` — removed `#ns-ws-history-btn` from workspace IDE topbar.
- `frontend/js/native-screens.js` — `STRICT_EMAIL_RE` validation on Step 1/Login/Accept-Invite + `inFlight` double-submit guards.
- `frontend/js/native-dashboard.js`, `frontend/css/native.css` — 5 distinct color-coded tinted status pills (`waiting`, `accepted`, `solving`, `invited`, `rejected`) for light & dark themes.
- `frontend/code-view.js`, `frontend/styles.css`, `frontend/enhancements.js` — pixel-aligned editor typography/overlay, explicit Save button + `Ctrl+S` + blur save + live save status badge + `Enter`/`Shift+Tab` editing ergonomics.
- `tasks/demand_forecast/analytics/demand_forecast.py`, `tasks/wallet_concurrency/wallet/operations.py`, `tasks/django_prod_500/billing/views.py`, `models.py`, `migrations/0014_add_status_reason.py` — removed all `# БАГ` / fix spoiler comments.
- `frontend/index.html` — bumped modified assets to `?v=101`.

## Magic values introduced
- None (kept existing `OTP_IP_MAX_REQUESTS = 10` / `OTP_IP_WINDOW_SECONDS = 600`; editor uses standard integer `13px / 20px` typography to eliminate fractional subpixel caret drift).

## Bugs found → fixed in-session | Insights → none | ADRs → none

## End state
All 6 reported issues fixed, verified with automated tests & JS checks, committed and pushed to `origin/main` (`?v=101`).

## Session Intent check
Achieved completely.
