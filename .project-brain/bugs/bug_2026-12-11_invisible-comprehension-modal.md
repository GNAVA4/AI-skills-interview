# BUG: Clicking «Завершить» appeared to do nothing due to invisible `.proto-modal-backdrop` + 8-axis radar crash
_Filed: 2026-12-11 session 021 | Status: fixed_
_Fixed: 2026-12-11 session 021_

## Symptom
On Render (and locally), clicking **«Завершить»** → **«Завершить и открыть разбор»** (`1:4110`) appeared to do nothing; additionally, submitting an 8-axis task (`ml_leakage_cv` / `data_cleaning`) crashed Screen `2.4` (`1:2542`) with `TypeError: Cannot read properties of undefined (reading 'dx')` at `enhancements.js:648`.

## Root cause
1. `openComprehensionModal()` (`frontend/enhancements.js`) appended `<div class="proto-modal-backdrop open"><div class="proto-modal-card">...</div></div>` to `document.body`, **but `.proto-modal-backdrop`, `.proto-modal-card`, and `.proto-modal-close` were never defined in `frontend/styles.css`**. Because `#viewport` is `position: fixed; inset: 0; overflow: hidden;`, the unstyled modal rendered invisibly behind `#viewport` while `runWithAnalysisLoader()` awaited its Promise forever.
2. `buildSingleRadarSvg()` (`frontend/enhancements.js`) had `labelOffsets` hardcoded for `N === 6` or `5` items, so `N = 8` (`ml_data` profile) left `labelOffsets[5..7]` as `undefined` and threw `TypeError` on `off.dx`.

## Fix
- Added `.proto-modal-backdrop`, `#stage.theme-dark .proto-modal-backdrop`, `.proto-modal-card`, and `.proto-modal-close` styles in `frontend/styles.css` (including `@media (max-width: 640px)`).
- Updated `openComprehensionModal()` in `frontend/enhancements.js` to mount inside `#stage`, guard against duplicate modals, and support backdrop-click & `Escape` dismiss; fixed `1:4110` test count display for non-`orders_dedupe` tasks before first test run.
- Replaced hardcoded `labelOffsets` in `buildSingleRadarSvg()` with trigonometric polar calculation supporting any `N >= 3` axes.
- Added `90000` ms `AbortController` timeout to `evaluateAttemptBackend()` in `frontend/ai-client.js`.
- Bumped `frontend/index.html` to `?v=25`.

## Verification
Verified locally in live browser (`35e62581-2ece-4d40-a163-bc930fa39202`, `0` JS console/page errors):
- Desktop `1440×900` (`#screen=1:3955`): «Завершить» → «Завершить и открыть разбор» → `.proto-modal-card` (`620×466`, centered) → `#cq-submit` → `#screen=1:2542` with 8-axis `.radar-hero-card` (`1116×278`) and `"Ответы на вопросы по коду"`.
- Mobile `390×844` (`#screen=1:3955`): `.proto-modal-card` (`x=16, width=358 <= 374`) opens cleanly and closes on `#cq-close`.

## Affected files
- `frontend/enhancements.js`
- `frontend/styles.css`
- `frontend/ai-client.js`
- `frontend/index.html`
