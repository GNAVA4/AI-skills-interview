# Session 064 — 2026-12-23 — Invite Card Cleanup, Interview Timer Fix & Dismissible Interview Q&A Modal (`?v=98`)

## Session Intent
Fix three live-QA issues reported by the user: remove the redundant «Создать ещё код» button on `4.2`, fix the frozen interview countdown timer on workspace mount/re-entry, and convert interview comprehension Q&A from the locking full-page screen `1:3559` to a dismissible popup modal over the IDE (matching training UX, per explicit user choice).

## What Changed
1. **`4.2` Invite Code Card ([native-dashboard.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/native-dashboard.js))**:
   - Removed the «Создать ещё код» button (`#ns-w-more`) and its click handler from the post-creation invite code card; kept «Копировать код», «Копировать сообщение для кандидата», and «К списку кандидатов →».
2. **Interview Countdown Timer & Heartbeat Lifecycle Fix ([enhancements.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/enhancements.js))**:
   - Root cause: `app.js` calls native `renderWorkspace` (which starts `timerInterval` and `heartbeatInterval` inside `enhanceWorkspace`) *before* calling `onScreenRender()`, which unconditionally ran `clearInterval(timerInterval)` / `clearInterval(heartbeatInterval)` and killed the newly created intervals on every mount and re-entry.
   - Fix: Track `wsIntervalsOwnerRoot = root` in `enhanceWorkspace` and only clear intervals in `onScreenRender` when `wsIntervalsOwnerRoot !== rootEl`. Also update the timer DOM immediately inside `applyServerAttemptData` and auto-stop if `timerTxt` is detached from DOM.
3. **Dismissible Interview Q&A Popup Modal without Pre-Submit Chat Lock ([enhancements.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/enhancements.js), [attempts.py](file:///c:/Users/rusla/Desktop/Фигма прототип/backend/attempts.py), [native-dashboard.js](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/js/native-dashboard.js), [test_db_auth_security.py](file:///c:/Users/rusla/Desktop/Фигма прототип/benchmarks/test_db_auth_security.py))**:
   - Confirmed user preference via `ask_question`: interview Q&A must open as a dismissible popup modal over the IDE (same UX as training), allowing the candidate to close (`✕` / Esc / backdrop / «Вернуться к задаче») and return freely to chat & code (preserving typed answer drafts in `state.wsComprehensionAnswers`).
   - Updated `1:4128` confirm handler to call `submitInterviewWithModal()` instead of navigating to full-page `1:3559`.
   - Updated `backend/attempts.py` so `comprehension-start` does not lock chat (`chatLocked: False`) and attempts in `comprehension` status remain usable for chat/tests until final `/submit` (which still strictly locks `/api/ai/chat` with `409`). Removed forced `1:3559` redirects from `renderInterviewRules` and `enhanceWorkspace` so any previously stuck interview attempt resumes cleanly in IDE.
   - Bumped `enhancements.js` and `native-dashboard.js` cache-busters to `?v=98` in [index.html](file:///c:/Users/rusla/Desktop/Фигма прототип/frontend/index.html).

## Verification Evidence
- `node --check frontend/js/native-dashboard.js` and `node --check frontend/enhancements.js` → **`JS_SYNTAX_OK`** (exit `0`).
- `python -m unittest benchmarks.test_db_auth_security -v` → **16/16 PASS** (`4.142s`), including updated `test_07_stage3_cross_account_interview_integrity_and_reports` (chat remains open before final submit, strictly `409` after final submit).
- `python benchmarks/eval_calibration_v2.py --offline` → **14/14 PASS (`OVERALL: ALL PASS`)**.
