# Session 021 — 2026-12-11 — Fix Invisible Comprehension Modal («Завершить») & 8-Axis Radar Crash
← [session_020](./session_020_2026-12-11_commit-push-multitask-fix.md)

## Session Intent
Diagnose and fix why clicking «Завершить» in Render appeared to do nothing, verify the full Finish → Comprehension Modal → Grader → Report `2.4` flow locally in the browser, and file the bug + session memory.

## What actually happened
1. **Root Cause 1 — Invisible Comprehension Modal**:
   - `openComprehensionModal()` (`frontend/enhancements.js`) created `.proto-modal-backdrop` / `.proto-modal-card` / `.proto-modal-close` on `document.body`, which had **zero CSS rules in `frontend/styles.css`**. Under `#viewport { position: fixed; inset: 0; overflow: hidden; }`, the modal rendered invisibly behind `#viewport` while `runWithAnalysisLoader()` hung awaiting its Promise.
   - Added full CSS rules in `frontend/styles.css`, mounted inside `#stage` (for light/dark theme variables), added duplicate-modal cleanup, backdrop-click, and `Escape` dismiss, and fixed `1:4110` test count fallback for `ml_leakage_cv` / `data_cleaning`.
2. **Root Cause 2 — 8-Axis Radar Crash on `2.4`**:
   - Live browser verification caught `Uncaught TypeError: Cannot read properties of undefined (reading 'dx')` at `enhancements.js:648` inside `buildSingleRadarSvg()` when `N = 8` (`ml_data` profile), because `labelOffsets` only had 6 or 5 items.
   - Replaced hardcoded `labelOffsets` with polar-angle calculation supporting any `N >= 3` axes.
3. **Evaluation Timeout Hardening (`frontend/ai-client.js`) & Cache Bump (`frontend/index.html`)**:
   - Added `90000` ms `AbortController` timeout to `evaluateAttemptBackend()`.
   - Bumped `frontend/index.html` to `?v=25`.

## Decisions made (with provenance)
- Compute `labelOffsets` trigonometrically for any `N` axes instead of maintaining per-count arrays `[inferred]`.
- Add `90000` ms `AbortController` timeout on `/api/ai/evaluate` (2× headroom over ~25–45s NeuroAdapter judge) `[inferred]`.

## What works now (with evidence)
- `node --check frontend/enhancements.js; node --check frontend/ai-client.js`: exit code `0`.
- Live browser E2E (`35e62581-2ece-4d40-a163-bc930fa39202`, `0` JS errors):
  - Desktop `1440×900` (`#screen=1:3955` → `1:4110` → `.proto-modal-card` `620×466` → `#cq-submit` → `#screen=1:2542` 8-axis `.radar-hero-card` + `"Ответы на вопросы по коду"`).
  - Mobile `390×844` (`#screen=1:3955` → `.proto-modal-card` `358px` wide at `x=16` → `#cq-close` clean close).

## Files changed
- `frontend/enhancements.js` — fixed `openComprehensionModal()`, `1:4110` test counter, and N-axis `buildSingleRadarSvg()`
- `frontend/styles.css` — added `.proto-modal-backdrop`, `.proto-modal-card`, `.proto-modal-close` + mobile width
- `frontend/ai-client.js` — added `90000` ms `AbortController` timeout to `evaluateAttemptBackend()`
- `frontend/index.html` — cache bump `?v=24` → `?v=25`

## Magic values introduced
- `90000` ms (`90s`) timeout on `evaluateAttemptBackend()` — 2× headroom for `qwen3.6-35b-a3b-code` judge at `max_tokens=6144` (~25–45s), prevents infinite loader if upstream stalls.
- Cache-busting query `?v=25` in `frontend/index.html`.

## Bugs fixed → [bug_2026-12-11_invisible-comprehension-modal](../bugs/bug_2026-12-11_invisible-comprehension-modal.md)

## End state
Full Finish → Comprehension Modal → Hybrid Grader → Report `2.4` flow verified locally (`?v=25`, uncommitted on `"R&D"`). Temporary `server.py` stopped. Ready to commit & push so Render redeploys.

## Session Intent check
Achieved 100%.
