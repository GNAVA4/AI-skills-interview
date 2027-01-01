# BUG: Report «Решить заново» Keeps Previous Dialog
_Filed: 2026-12-14 session 027 | Status: fixed_
_Fixed: 2026-12-14 session 027_

## Symptom
Clicking «Решить заново» (`[data-nm="Кнопка / Решить заново"]`) on report screens (`1:2542`, `99:15900`, `99:14307`, `99:16164`) navigated to `1:3955` with the previous completed conversation, code, and test run counters still intact.

## Root cause
The Figma link on `[data-nm="Кнопка / Решить заново"]` only navigated to `1:3955` without resetting `state.wsMessages`, `state.wsCode`, `state.wsDirty`, or `state.wsTaskMeta`.

## Fix
Added `resetWorkspaceSession(taskId)` and `bindReportRetryButton(root)` in `frontend/enhancements.js` to clone/rebind `[data-nm="Кнопка / Решить заново"]` on all 4 report screens, clearing session state before navigating to `1:3955`.

## Verification
Browser E2E on `http://127.0.0.1:8765/index.html?v=29` (`73fc112a-0e08-414c-a966-82ff4866c3f1`): sent `"тест отчёта"` → submitted → clicked «Решить заново» on `1:2542` → landed on `1:3955` with empty dialog (`hasPrevMsg=false`, `~0 ток.`, `Журнал · 0`).

## Affected files
- `frontend/enhancements.js` — `resetWorkspaceSession()`, `bindReportRetryButton()`
