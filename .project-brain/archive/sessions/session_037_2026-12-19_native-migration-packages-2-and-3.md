# Session 037 — 2026-12-19 — Native 1-to-1 Migration: Packages 2 & 3 (?v=68)

## Intent
Port Package 2 (Dashboard Shell + 8 Candidate screens: `2.1`, `2.2`, `2.6`, `2.7`, `3.2`, `3.4`, `3.6`, `3.7`) and Package 3 (6 Hiring & Account screens: `4.1`, `4.2`, `5.1`, `5.2`, `6.1`, `6.2`) 1-to-1 to clean native HTML/CSS/JS while fixing all mobile, dark-mode, and layout bugs, and verify all 14 screens × 3 modes in external Chrome.

## Changes
- `frontend/enhancements.js`: Exposed `getState`, `persistState`, `applyTheme`, `showToast`, `openLMStudioModal`, `openInterfaceSettingsModal`, `openRichModal`, `closeRichModal`, `goBack` on `window.__PROTO_ENHANCE__` so native screens stay 100% synced with live state and modals.
- `frontend/css/native.css`: Added complete native Dashboard Shell (240px sidebar, working 3-state `☀/☾/🖥` theme switch, mobile slide-over drawer, topbar breadcrumbs + user pill + logout, rounded sheet, underline tabs, responsive tables, split grids, wizard progress, radio cards, profile 2-col layout) strictly using `--t-*` tokens.
- `frontend/js/native-dashboard.js`: Implemented 1-to-1 native renderers for all 14 screens (and all 53 variant screen IDs, including remaining `1.1` filter variants):
  - **Package 2**: `2.1` (12 IDs), `2.2`, `2.6` (3 IDs), `2.7`, `3.2` (2 IDs), `3.4` (fixed Dark Mode missing `?` glyph), `3.6`, `3.7`.
  - **Package 3**: `4.1` (5 IDs, synced with `state.candidateDecisions`), `4.2` (15 IDs, clean 3-step interactive wizard, zero duplicate card, unclipped preview), `5.1` (zero mobile overlaps), `5.2` (4 working tabs + live Publish readiness activation), `6.1` (persists to `state.userProfile` + AI settings modal trigger), `6.2` (6 IDs).
- `frontend/index.html`: Loaded `js/native-dashboard.js` and bumped cache-bust to `?v=69`.
- Report «Факт из сессии» formatting fix (`styles.css`, `enhancements.js`, `metrics-catalog.js`): restored full callout border + uppercase label + inline code chip formatting in `.sk-evidence-box`, fixed missing `--t-bg-subtle` variable in `openMetricModal`, and fixed mobile `.sk-detail-toggle` height clipping (`min-height: 30px; height: auto`).

## Verification Evidence
- `node --check frontend/js/native-dashboard.js frontend/js/native-screens.js frontend/enhancements.js` → exit `0`.
- External Chrome CDP (`scratch/verify_batch23.js`) across all 14 screens × 3 modes (`1440×900` Light, `1440×900` Dark, `390×844` Mobile) = **42/42 passed, 0 issues** (`0` console errors, `0` horizontal overflow, `activeTheme` matches Light/Dark, `isNative: true`).
- Interactive checks verified: `4.2` wizard steps 1→2→3 (`Шаг 2 из 3: Настройки`, `Шаг 3 из 3: Кому отправить`); `5.2` adding 3rd reference path step flips `Опубликовать` from disabled (`true`) to enabled (`false`).
- Visual PNG audit via `read_file` caught & fixed 4 subtle issues: `.ns-utabs` 1px vertical scrollbar on Windows Chrome, `4.1` status column width (`170px` → `196px`), `5.2` mobile grid `min-width: 0` (`54px` overflow → `0px`), and `.ns-filter-row .ns-select` mobile scoping (preventing `<select>` collapse inside `.ns-field` column flex).

## Next
- Package 4: Native shells for IDE (`2.3`/`2.5`/`3.5`), Reports (`2.4`/`4.3`), Comparison (`4.5`), Rubric Builder (`5.3`) mounting existing `enhancements.js` engines, then removing `screens.js` (3.35 MB).
