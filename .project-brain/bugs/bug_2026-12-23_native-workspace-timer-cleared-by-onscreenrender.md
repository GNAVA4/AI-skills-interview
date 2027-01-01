# Bug — 2026-12-23 — Native `renderWorkspace` interview timer & heartbeat killed by `onScreenRender`

- **Severity**: high
- **Status**: fixed (Session 064, `?v=98`)
- **Symptom**: In interview mode (`1:4039`), after entering or leaving and re-entering the workspace, the countdown timer displayed a frozen time and never ticked down (and `heartbeatInterval` also stopped running).
- **Root Cause**: In `frontend/app.js` (`renderScreen`), native screens (`window.__NATIVE_SCREENS__[screenId]`) run BEFORE `window.__PROTO_ENHANCE__.onScreenRender(screenId, rootEl, scr)`. `renderWorkspace` mounted `enhanceWorkspace(root, screenId)` synchronously and created `timerInterval` + `heartbeatInterval`, and milliseconds later `onScreenRender()` ran unconditionally and called `clearInterval(timerInterval)` and `clearInterval(heartbeatInterval)` before its `if (rootEl.dataset.nativeScreen) return;` guard.
- **Fix**: Added `wsIntervalsOwnerRoot` tracking in `frontend/enhancements.js`: `enhanceWorkspace` clears any previous intervals and sets `wsIntervalsOwnerRoot = root`, while `onScreenRender` only clears intervals when `wsIntervalsOwnerRoot !== rootEl` (navigating away to a different screen). Also added DOM-detachment self-cleanup inside `timerInterval` and immediate `timerTxt` refresh in `applyServerAttemptData`.
