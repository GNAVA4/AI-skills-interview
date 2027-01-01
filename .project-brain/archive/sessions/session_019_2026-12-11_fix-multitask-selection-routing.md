# Session 019 — 2026-12-11 — Fix Multi-Task Selection & Dynamic Rendering Across All Screens
← [session_018](./session_018_2026-12-11_commit-push-ui-mobile.md)

## Session Intent
Ensure selecting any of the 3 runnable tasks (`orders_dedupe`, `ml_leakage_cv`, `data_cleaning`) from any catalog, bank, or invite screen dynamically renders that exact task's title, condition, files, tests, and workspace everywhere — never falling back to `"Сервис заказов: дедупликация"`.

## What actually happened
1. **Centralized Task Metadata (`frontend/enhancements.js`)**:
   - Added `RUNNABLE_TASKS_INFO`, `getActiveTaskInfo()`, and `selectTaskId(taskId)`.
2. **Dynamic Condition Screens `1:1872` & `1:1371` (`injectWhatProblemTestsOnCondition`)**:
   - Synced topbar breadcrumb, left-column title/metaLine, removed the static Figma `orders/dedupe.py` spec sibling (`Файлы проекта / Тесты / Ограничения`), and rebuilt `[data-nm="Условие"]` cleanly in normal flex flow with the active task's description, files, tests, and constraints.
3. **Workspace Sync (`enhanceWorkspace`)**:
   - Added `syncWorkspaceTopbarTitle()` to update `.ws-topbar` title immediately and on `loadTaskIntoWorkspace()`.
   - Removed the duplicated dead `loadTaskIntoWorkspace` inside `#ws-open-hint-btn`.
   - Prevented flashing `CAT.workspace.files` (`orders/dedupe.py`) and `AI.evaluateDedupeCode` when loading/opening `ml_leakage_cv` or `data_cleaning`.
4. **Catalog, Task Bank, Invite & Editor (`2.1`, `1.1`, `5.1`, `4.2`, `5.2`)**:
   - Bound `pointerdown` + `click` (capture) `selectTaskId()` on runnable catalog rows.
   - Cloned `ml_leakage_cv` and `data_cleaning` rows/cards in `1:5172` (`5.1`) and `1:4348` (`4.2`) with live preview sync, and synced `1:5360` (`5.2`) editor fields to `getActiveTaskInfo()`.
   - Bumped `frontend/index.html` to `?v=24`.

## Decisions made (with provenance)
- Centralize all 3 task metadata blocks in `RUNNABLE_TASKS_INFO` and rebuild `[data-nm="Условие"]` in normal flow on `1:1872`/`1:1371` `[inferred]`.

## What works now (with evidence)
- `node --check frontend/enhancements.js`: exit code `0`.
- Browser verification (`26031200-8afa-48c3-8917-d32dcf0092b4`, `1440×900`, `0` JS errors):
  - `1:1671` → `"Утечка признаков в модели"` → `1:1872` (`ml/validation.py`, zero `orders/dedupe.py`) → `1:3955` (`.ws-topbar` = `"Утечка признаков в модели"`, `ml` & `tests` folders, live `2 из 3` smoke tests).
  - `1:1671` → `"Очистка датасета заказов"` → `1:1872` (`analytics/cleaner.py`) → `1:3955` (`analytics` & `tests` folders).
  - `1:1246` → `"Очистка датасета заказов"` → `1:1371` (`analytics/cleaner.py`, zero `orders/dedupe.py`).
  - `1:4348`: all 3 tasks listed; clicking `"Утечка признаков в модели"` updates invite preview.

## Files changed
- `frontend/enhancements.js` — `RUNNABLE_TASKS_INFO`, dynamic `1:1872`/`1:1371`, workspace topbar & loading sync, `5.1`/`4.2`/`5.2` multi-task wiring
- `frontend/index.html` — cache bump `?v=23` → `?v=24`

## Magic values introduced
- Cache-busting query `?v=24` in `frontend/index.html`.

## Bugs fixed → [bug_2026-12-11_static-task-condition-screen](../bugs/bug_2026-12-11_static-task-condition-screen.md)

## End state
Multi-task selection and rendering works across all catalogs, condition screens, workspace, bank, and invite flows (`?v=24`, uncommitted locally on `"R&D"`). Temporary `server.py` stopped.

## Session Intent check
Achieved 100%.
