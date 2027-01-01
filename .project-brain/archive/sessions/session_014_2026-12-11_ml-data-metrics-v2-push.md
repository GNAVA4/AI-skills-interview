# Session 014 — 2026-12-11 — 8-Axis ML/Data Metrics, AST Code Analyzer, Smoke-Trap & Black-Box Guardrails (`c35e34e`)
← [session_013](./session_013_2026-12-11_ml-data-tasks-hidden-tests.md)

## Session Intent
Implement the 8-axis `ml_data` metric profile (`Работа с данными`, `Граничные случаи`, `Качество кода`, AST+difflib analyzer, `Smoke-trap` and `Black-box pass` guardrails), verify all edge cases, commit on `"R&D"`, and push to `origin/R&D`.

## What actually happened
1. **Static Code Analyzer (`backend/code_analyzer.py`)**:
   - Pure Python stdlib (`ast` + `difflib`) analyzer scoring 1..5 on syntax validity, stdlib-only imports (`Зависимости`), public function signature preservation (`Сохранение API`), anti-patterns (`except: pass`, bare `except:`, `eval`/`exec`, `print()`), and diff ratio for `debug_existing`.
2. **Test Category Tags (`task_spec.json`)**:
   - Added `metricProfile: "ml_data"`, `publicApi`, and `testCategories` (`data_quality`, `edge_case`) to `tasks/ml_leakage_cv/task_spec.json` and `tasks/data_cleaning/task_spec.json` (and `metricProfile: "core_6"` + `publicApi` to `tasks/orders_dedupe/task_spec.json`).
3. **Multi-Profile Hybrid Grader (`backend/grader.py`)**:
   - Added `METRIC_PROFILES`: `core_6` (6 axes for `orders_dedupe`, 100% backward compatible) and `ml_data` (8 axes summing to 100%: `Постановка запроса` 15%, `Проверка ответа ИИ` 20%, `Итерации и правки` 10%, `Понимание решения` 15%, `Работа с данными` 15%, `Граничные случаи` 10%, `Качество кода` 10%, `Эффективность` 5%).
   - Added `Smoke-trap` guardrail (caps `Проверка ответа ИИ ≤ 2` when visible smoke `100%` but hidden `< 60%`) and `Black-box pass` guardrail (caps `Понимание решения ≤ 2` when tests pass but comprehension Q&A left blank).
   - Added deterministic calibration guardrails and per-criterion `criteria` rows for `Работа с данными`, `Граничные случаи`, and `Качество кода`, plus dynamic LLM judge prompt extension with `comprehensionQuestions` reference rubrics.
4. **Frontend Catalog & Cache Bump (`?v=20`)**:
   - Added `"Качество кода"` description/scale/questions to `frontend/metrics-catalog.js` so `?` modals work for all 8 axes.
   - Bumped `frontend/index.html` to `?v=20`.
5. **Commit & Push**:
   - Committed 23 project files on `"R&D"` as `c35e34e` (excluded untracked local `.pptx`/`.docx` files) and pushed to `origin/R&D`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Keep `core_6` for `orders_dedupe` and add `ml_data` (8 axes) for ML/Data tasks | Replace `core_6` everywhere vs per-task `metricProfile` | Preserves existing calibrated `eval_calibration.py` for `orders_dedupe` while giving ML/Data tasks objective domain axes (`Работа с данными`, `Граничные случаи`, `Качество кода`) | `[user]` + `[inferred]` |

## What we tried that didn't work
- _(none — all assertions passed on first run)_

## What works now (with evidence)
- `verify_metrics_v2.py`: `ALL V2 METRICS & GUARDRAILS VERIFIED!`:
  - `orders_dedupe`: `core_6` (6 axes, sum=100).
  - `ml_leakage_cv` GOLD: `ml_data` (8 axes, sum=100, `score=100`, all domain axes `5/5`, `12/12` tests).
  - `Black-box pass` guardrail: GOLD `12/12` + empty Q&A → `Понимание решения 5→2`.
  - `Smoke-trap` guardrail: naive `data_cleaning` (`3/3` visible, `1/10` hidden) → `Проверка ответа ИИ 3→2`, `Работа с данными = 2`.
  - AST analyzer: `import pandas` + wrong fn + `except: pass` + `print()` → `score = 1`.
- `node --check frontend/metrics-catalog.js; node --check frontend/ai-client.js; node --check frontend/enhancements.js`: exit code `0`.
- Git commit `c35e34e` on `"R&D"`.

## Files changed
- `backend/code_analyzer.py` — AST + difflib deterministic code quality analyzer
- `backend/grader.py` — `ml_data` 8-axis profile, `Smoke-trap` & `Black-box pass` guardrails, rubric-backed Q&A judging
- `tasks/*/task_spec.json` — `metricProfile`, `publicApi`, `testCategories`
- `frontend/metrics-catalog.js`, `frontend/index.html` — `"Качество кода"` catalog entry, `?v=20`

## Magic values introduced
- `smoke_trap` threshold: `hidden_passed / hidden_total < 0.6` when `visible == 100%` — catches solutions failing ≥40% of hidden checks despite green smoke tests.
- `diff_ratio > 0.75` penalty in `code_analyzer.py` for `debug_existing` — flags full-file rewrites in targeted bugfix tasks.

## Bugs found → none | Insights → none | ADRs → none

## End state
Branch `"R&D"` committed at `c35e34e` and pushing to `origin/R&D` (auto-deploys to Render.com).

## Session Intent check
Achieved 100%.
