# Session 057 — 2026-12-21 — Remove Duplicate Chat Hint Button, Remove Chat Focus Ring, Shorten Placeholder (`?v=91`)
← [Session 056](./session_056_2026-12-21_ui-consistency-svg-icons-and-design-concepts.md)

## Session Intent
Remove the duplicate «Подсказка» button next to the chat composer (keeping «Запросить подсказку (L1–L3)» in the left condition pane), remove the blue/teal focus outline on the chat composer/textarea, and shorten the chat placeholder to «Что нужно сделать в проекте…» (`?v=91`).

## Changes Made
- **`frontend/enhancements.js`**:
  - Removed `#ws-tiered-hint-btn` from `.ws-composer-left` (left pane `#ws-open-hint-btn` remains the single entry point for tiered L1–L3 hints in training mode; stuck banner kept dynamic).
  - Shortened `.ws-composer-ta` placeholder to `"Что нужно сделать в проекте…"`.
- **`frontend/styles.css`**:
  - Added `.ws-composer-ta:focus, .ws-composer-ta:focus-visible { outline: none !important; box-shadow: none !important; }`.
  - Removed `outline: 1px solid var(--t-focus-ring)` and focus-ring border swap on `.ws-composer-card:focus-within` (light & dark).
- **`frontend/index.html`**: bumped cache-bust on `styles.css` and `enhancements.js` to `?v=91`.

## Verification Evidence
- `node --check frontend/enhancements.js` → exit `0`.
- Python checks → `VERIFY_V91_OK` (`styles.css` braces balanced, `ws-tiered-hint-btn` absent, `ws-open-hint-btn` preserved, shortened placeholder present).

## End State
Local dev server running at `http://127.0.0.1:8765/index.html` serving `?v=91`.
