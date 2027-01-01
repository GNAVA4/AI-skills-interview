# Session 053 — 2026-12-20 — Add `wallet_concurrency` & `demand_forecast` Tasks + Task Authoring Guide (`?v=88`)

**Session Intent:** Add two large-scale, AI-delegation-friendly production tasks (`wallet_concurrency` on `backend_incident` profile and `demand_forecast` on `ml_data` profile) with full hidden test suites, sync grader/frontend catalogs, and publish `docs/TASK_AUTHORING_AND_METRICS_GUIDE.md`.

## Changes Made
1. **New Backend Task `wallet_concurrency` («Гонки и утечки в Django-кошельке», `metricProfile: backend_incident`)**:
   - `tasks/wallet_concurrency/wallet/models.py`: thread-safe Django-ORM-compatible persistence layer (`transaction.atomic()`, `select_for_update()` with per-row locks & deadlock cycle detector, `Wallet`, `Transaction`, `LedgerEntry`, `IdempotencyRecord`).
   - `tasks/wallet_concurrency/wallet/operations.py`: broken starter payment service (TOCTOU race, A↔B transfer deadlock, missing idempotency/409, float drift, missing LedgerEntry & hold/capture/release, `except: pass` leaving stuck `pending` txs).
   - `tasks/wallet_concurrency/logs/wallet_prod.log`: production incident log.
   - `tasks/wallet_concurrency/tests/test_operations.py` + `runner.py` + `task_spec.json`: 4 visible smoke tests + 8 hidden tests (20-thread withdraw/mixed stress, bidirectional A↔B transfer deadlock & money conservation, idempotency replay & 409 conflict, Decimal & LedgerEntry audit, hold/capture/release `available_balance`, input validation, no stuck `pending`).
2. **New ML/Data Task `demand_forecast` («Прогноз спроса в Магнит Косметик», `metricProfile: ml_data`)**:
   - `tasks/demand_forecast/analytics/features.py`: pure-stdlib feature/calendar/business-metric helpers (`build_promo_index`, `get_promo_discount`, `days_since_last_promo`, `compute_wape`, `compute_asymmetric_loss`, `compute_bias`, `round_to_moq`).
   - `tasks/demand_forecast/analytics/demand_forecast.py`: broken starter forecasting pipeline (stockout censored-demand spiral, post-promo hangover in 14d lag, random split + fake R², missing cold-start & MOQ, input mutation).
   - `tasks/demand_forecast/logs/inventory_audit.log`: retail operations audit log.
   - `tasks/demand_forecast/tests/test_forecast.py` + `runner.py` + `task_spec.json`: 3 visible smoke tests + 7 hidden tests (stockout spiral recovery, post-promo stability, strict temporal walk-forward CV `train_max_date < val_min_date`, WAPE + asymmetric margin/holding metric replacing R², cold-start category hierarchy, MOQ + future promo uplift, non-mutation & determinism).
3. **Backend & Frontend Integration (`?v=88`)**:
   - `tasks/registry.py`: registered `wallet_concurrency` and `demand_forecast` (now 6 runnable tasks).
   - `backend/grader.py`: added `_get_task_domain_copy()` entries and ownership signal regex tokens for both tasks.
   - `frontend/enhancements.js`, `frontend/metrics-catalog.js`, `frontend/js/native-dashboard.js`, `frontend/js/native-screens.js`, `frontend/index.html` (`?v=88`): added both tasks to catalog, invite wizard `4.2`, hints, and recommended rubrics.
4. **Engineering Standard (`docs/TASK_AUTHORING_AND_METRICS_GUIDE.md`)**:
   - Documented end-to-end task authoring checklist, zero-dependency Render stdlib rule, `metricProfile` + `testCategories` synchronization, `decisions` regex & anti-Pink-Elephant guidelines, Q&A rubric design, and anti-inflation / anti-deflation calibration standards.

## Verification Evidence
- End-to-end verification script:
  - `wallet_concurrency`: starter `4/4` visible, `0/8` hidden; reference solution `12/12` pass; grader calibration `empty=0, passive=9, strong=100`.
  - `demand_forecast`: starter `3/3` visible, `0/7` hidden; reference solution `10/10` pass; grader calibration `empty=0, passive=12, strong=100`.
  - Hidden tests confirmed stripped from browser payloads (`TestHiddenEvaluation` absent).
  - Result: **`ALL_NEW_TASKS_AND_CALIBRATION_OK`**.
- `python benchmarks/eval_calibration_v2.py --offline`: **`OVERALL: ALL PASS`**.
- `node --check` on `enhancements.js`, `metrics-catalog.js`, `js/native-dashboard.js`, `js/native-screens.js`: exit code `0`.
