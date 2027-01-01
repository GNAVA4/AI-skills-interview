# BUG: Clicking any task in catalogs opened hardcoded `orders_dedupe` condition and topbar
_Filed: 2026-12-11 session 019 | Status: fixed_
_Fixed: 2026-12-11 session 019_

## Symptom
Selecting `"Утечка признаков в модели"` or `"Очистка датасета заказов"` in the catalog (`1:1671`, `1:1246`, `1:5172`, `1:4348`) always opened `"Сервис заказов: дедупликация"` (`orders/dedupe.py`) on `1:1872`/`1:1371`, and `.ws-topbar` in `1:3955` kept displaying `"Сервис заказов: дедупликация"`.

## Root cause
1. All catalog rows in `frontend/screens.js` navigate to shared static screens (`1:1872` / `1:1371`) whose title, breadcrumb, description, and spec table (`Файлы проекта` / `Тесты` / `Ограничения` sibling in `leftCol`) were hardcoded to `orders_dedupe`.
2. `enhanceWorkspace()` never updated `.ws-topbar` title, fell back to `orders-service` text and `CAT.workspace.files` while loading, and had a duplicated dead `loadTaskIntoWorkspace` nested inside `#ws-open-hint-btn`.
3. `1:5172` (`5.1`) and `1:4348` (`4.2`) only had 1 runnable task card in the Figma export.

## Fix
- Added centralized `RUNNABLE_TASKS_INFO`, `getActiveTaskInfo()`, and `selectTaskId()` in `frontend/enhancements.js`.
- Updated `injectWhatProblemTestsOnCondition()` (`1:1872`, `1:1371`) to sync topbar/header, remove the static `orders/dedupe.py` spec sibling, and rebuild `[data-nm="Условие"]` in normal flex flow.
- Updated `enhanceWorkspace()` to sync `.ws-topbar` title, remove dead nested `loadTaskIntoWorkspace`, avoid flashing `orders/dedupe.py` files/tests while loading another task.
- Bound `pointerdown` + `click` (capture) `selectTaskId()` on catalog rows and cloned the other 2 runnable tasks in `1:5172` (`5.1`) and `1:4348` (`4.2`), plus synced `1:5360` (`5.2`).
- Bumped `frontend/index.html` to `?v=24`.

## Verification
Verified in live browser (`26031200-8afa-48c3-8917-d32dcf0092b4`, `1440×900`, `0` JS errors) across `1:1671 -> 1:1872 -> 1:3955` for `ml_leakage_cv` (`2/3` smoke tests) and `data_cleaning`, `1:1246 -> 1:1371`, and `1:4348`.

## Affected files
- `frontend/enhancements.js`
- `frontend/index.html`
