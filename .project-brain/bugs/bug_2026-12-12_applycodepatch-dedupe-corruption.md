# Bug: applyCodePatch & stub fallback corrupted analytics/cleaner.py with def deduplicate_orders
- **ID**: `bug_2026-12-12_applycodepatch-dedupe-corruption`
- **Severity**: high
- **Status**: fixed (Session 023)

## Symptom
When solving `data_cleaning` (`analytics/cleaner.py`), applying a code patch or hitting the offline stub wrapped/replaced the file with `def deduplicate_orders(orders: list[dict]) -> list[dict]:` and logged `Обновлён файл orders/dedupe.py`. Report `2.4` and `Код решения` (`99:14307`) also still showed `Сервис заказов: дедупликация` in the header/subtitle and static code block.

## Root Cause
1. `frontend/enhancements.js` (`applyCodePatch`) unconditionally checked `if (newCode.includes("def deduplicate_orders"))` and wrapped anything else in a hardcoded `def deduplicate_orders` template.
2. `backend/server.py` (`build_stub_agent_reply`) always returned `orders_dedupe` code regardless of `spec["id"]`.
3. `syncDynamicScoresToFigmaDom` and `injectAnnotatedCodeDiff` did not update the static Figma task title/subtitle or replace static `99:14307` code on live sessions.

## Fix
- Guarded the snippet-wrapping branch in `applyCodePatch()` strictly to `wsTaskId === "orders_dedupe"` and used dynamic `activeFileName` across logs, buttons, and toasts.
- Updated `build_stub_agent_reply(prompt, spec)` to return a neutral non-code message for non-`orders_dedupe` tasks.
- Synced report header/subtitle/breadcrumb and `99:14307` «Код решения» to the active task & live diff.
