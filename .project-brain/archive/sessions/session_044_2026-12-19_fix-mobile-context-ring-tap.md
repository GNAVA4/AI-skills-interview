# Session 044 — Fix Mobile Tap on Context Window Ring Opening Metric Modal
_Date: 2026-12-19_

## Session Intent
Fix mobile UX bug where tapping the Context Window ring (`#ws-comp-tok`) opened the full «Потребление токенов» metric description modal instead of toggling the compact context popover.

## Changes Made
- **`frontend/enhancements.js`**: Changed `#ws-comp-tok` click handler from `openMetricModal("Потребление токенов")` to toggling `.is-open` on `.ws-ctx-wrap` (with outside-click close).
- **`frontend/styles.css`**: Replaced `.ws-ctx-wrap:focus-within .ws-ctx-popover` with `.ws-ctx-wrap.is-open .ws-ctx-popover` so hover works on desktop and clean tap-toggle works on mobile.
- **`frontend/index.html`**: Bumped `styles.css` and `enhancements.js` to `?v=81`.

## Evidence
- `node --check frontend\enhancements.js`: exit `0`.
- External Chrome CDP (`390×844` mobile on `1:3955`): `{"popOpen":true,"modalOpen":false,"closedOutside":true}`, exit `0`.
