# Session 036 — Incremental 1-to-1 Native HTML/CSS Migration (Batch 1: Auth & Guest, ?v=65)

- **Date**: 2026-12-19
- **Session Intent**: Perform full 28-screen external Chrome design audit, introduce zero-loss `window.__NATIVE_SCREENS__` hook preserving 100% of `enhancements.js` & `styles.css` tokens, and migrate Batch 1 (7 Guest & Auth screens) 1-to-1 to clean native HTML/CSS.

## Summary of Changes
1. **Zero-loss native screen hook (`frontend/app.js`, `frontend/enhancements.js`, `frontend/index.html`)**:
   - Added `window.__NATIVE_SCREENS__` dispatch in `app.js` `renderScreen()` so migrated screens render clean semantic HTML/CSS without Figma `.fn`/`.ft` absolute coordinates while all unmigrated screens and all 7,122 lines of `enhancements.js` engines continue working unchanged.
   - Exposed `selectTaskId` and `getActiveTaskId` on `window.__PROTO_ENHANCE__` and guarded `onScreenRender` for native screens so Figma patches don't duplicate elements.
   - Bumped cache-bust in `frontend/index.html` to `?v=65`.
2. **Exact-token Native CSS (`frontend/css/native.css`)**:
   - Built strictly on `--t-*` variables from `styles.css` (`#stage` / `#stage.theme-dark`) for zero color drift across Light & Dark themes.
   - Responsive mobile layout (`≤768px`, `≤820px`) fixing topbar clipping, auth form right-overflow (`+26px`), and `3.3` two-column overlap.
3. **Batch 1 — 7 Screens Ported 1-to-1 (`frontend/js/native-screens.js`)**:
   - `1:1246` / `65:10096` (`1.1` Guest Catalog): exact hero, invite code box, pill search, filters, task rows wired to `selectTaskId`.
   - `1:1371` (`1.2` Guest Task Condition): exact 2-column layout with right «Решить задачу» CTA card, dynamic rendering for all 4 real tasks (`orders_dedupe`, `data_cleaning`, `ml_leakage_cv`, `django_prod_500`), 6 checks + tags.
   - `1:1424` (`1.3` Login): `Почта | Код приглашения` tabs, password eye toggle, GitHub & Yandex (`Я`) OAuth buttons.
   - `1:1480` & `1:1534` (`1.4` Register steps 1–2): exact fields, OAuth buttons, role selection cards.
   - `1:1581` (`1.5` Forgot Password): exact copy (`Пришлём ссылку, она действует час.`, `Почта аккаунта`, `‹ Назад ко входу` below CTA).
   - `1:1612` (`3.3` Accept Invite): exact borderless 2-column desktop layout, clean 1-column mobile stack, single back link.

## Verification Evidence
- `node --check` on `frontend/app.js`, `frontend/enhancements.js`, `frontend/js/native-screens.js` → exit `0`.
- External Google Chrome CDP audit (`verify_batch1.js`) across all 7 Batch 1 screens × 3 modes (`1440×900` Light, `1440×900` Dark, `390×844` Mobile) = **21/21 checks passed** (`0` console errors, `0` horizontal overflows).
- Visually inspected side-by-side rendered PNGs (`1_1`, `1_2`, `1_3`, `1_4a`, `1_4b`, `1_5`, `3_3`) against original `audit_shots/` confirming 1-to-1 parity.
