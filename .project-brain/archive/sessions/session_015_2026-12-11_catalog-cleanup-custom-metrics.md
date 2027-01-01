# Session 015 — 2026-12-11 — Catalog Cleanup (3 Real Runnable Tasks + Badges) & Custom Rubric Metrics Override (`61e9fbe`)
← [session_014](./session_014_2026-12-11_ml-data-metrics-v2-push.md)

## Session Intent
Remove all non-runnable Figma template tasks from the UI catalog (keeping only `orders_dedupe`, `ml_leakage_cv`, `data_cleaning` with live «Можно решить» badges), and wire custom rubric metrics override from «Конструктор оценки» into `backend/grader.py`.

## What actually happened
1. **Catalog Cleanup & Live Badges (`frontend/enhancements.js`)**:
   - Filtered `enhanceTaskCatalogSmartFilter()` (`2.1`, `1.1`, `5.1`, and filtered catalog views) and `enhanceInviteTaskSmartFilter()` (`4.2`) to keep ONLY the 3 real runnable tasks (`Сервис заказов: дедупликация`, `Утечка признаков в модели`, `Очистка датасета заказов`), removing the 9 static Figma template rows and updating tab counts (`Все 3`, `Бэкенд 1`, `Данные и ML 2`).
   - Added green `.runnable-task-pill` badges (`● Можно решить · 12 тестов` / `3 smoke + 9 скрытых` / `3 smoke + 10 скрытых`) on each runnable row.
   - Made `injectWhatProblemTestsOnCondition()` (`2.2`/`1.2`) reflect the currently selected `state.wsTaskId`.
2. **Customizable Per-Task Metrics (`backend/grader.py`, `frontend/ai-client.js`, `frontend/enhancements.js`)**:
   - Extended `get_metric_specs(metric_profile, custom_metrics)` to accept optional `customMetrics` from `POST /api/ai/evaluate` (normalizing weights to 100%) and guarded all key lookups in `apply_calibration_guardrails()` so any custom subset of metrics works cleanly without `KeyError`.
   - Wired `state.useCustomRubric` + `state.rubricMetrics` from «Конструктор оценки» into `evaluateAttemptBackend()`.
   - Bumped `frontend/index.html` to `?v=21`.
3. **Commit & Push**: Committed `61e9fbe` on `"R&D"` and pushed to `origin/R&D`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Keep only 3 real runnable tasks in catalog | Show all 12 with disabled templates vs show only 3 real runnable tasks | User explicitly asked to remove template mocks and keep only the 3 real solvable tasks with clear badges | `[user]` |
| Allow overriding default task metrics via `customMetrics` | Hardcode metrics per task vs default profile + custom override from Rubric Constructor | Gives sensible defaults (`core_6` / `ml_data`) while letting interviewers customize metrics and weights for any task | `[user]` + `[inferred]` |

## What works now (with evidence)
- `verify_metrics_v2.py`: `ALL V2 METRICS & GUARDRAILS VERIFIED!`
- Custom metrics override test: `CUSTOM_METRICS_OK: [('Постановка запроса', 30, 1), ('Работа с данными', 40, 1), ('Качество кода', 30, 1)]` (also caught & fixed `KeyError` when `"Проверка ответа ИИ"` is omitted from custom subset).
- `node --check frontend/ai-client.js; node --check frontend/enhancements.js`: exit code `0`.
- Commit `61e9fbe` pushed to `origin/R&D`.

## Files changed
- `backend/grader.py` — `customMetrics` override, weight normalization, safe guardrail key checks
- `frontend/ai-client.js` — pass `customMetrics` to `/api/ai/evaluate`
- `frontend/enhancements.js` — filter catalog & invite screens to 3 runnable tasks with badges, wire `useCustomRubric`, dynamic `2.2` condition
- `frontend/index.html` — cache bump `?v=20` → `?v=21`

## Magic values introduced
- Cache-busting query `?v=21` in `frontend/index.html`.

## Bugs found → none | Insights → none | ADRs → none

## End state
Branch `"R&D"` synced with `origin/R&D` at `61e9fbe`.

## Session Intent check
Achieved 100%.
