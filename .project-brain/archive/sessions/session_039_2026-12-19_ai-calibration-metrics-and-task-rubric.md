# Session 039 — 2026-12-19 — AI Calibration, Asymmetric Scoring, Socratic Gating & Per-Task Rubric UI
← [session_038](./session_038_2026-12-19_native-migration-package-4-complete.md)

## Session Intent
Fix all 7 user-reported AI-grading, decision-gating, and scoring-calibration defects (`backend/grader.py`, `backend/assistant.py`, `backend/code_analyzer.py`, `tasks/*/task_spec.json`, `tasks/registry.py`), add an ergonomic inline recommended metrics & weights configurator on task detail screens (`2.2` / `1.2`) before starting a task, fix frontend diff-review telemetry & report formula rendering, verify with a multi-archetype live LLM suite + 3 parallel audit subagents + Chrome CDP, and record ADR 006.

## What actually happened
1. **Task specs & registry (`tasks/*/task_spec.json`, `tasks/registry.py`)**: Replaced cartoonish strawman options with plausible engineering tradeoffs at varied positions (eliminated Option-B bias), replaced bare `пуст`/`ноль`/`59`/`00`/`400`/`std` and removed `провер`/`тест` from `edgeKeywords`, softened diagnosis-spoiling questions in `django_prod_500`, and exposed `metricProfile`, `recommendedMetrics`, `defaultCodeWeight: 5`, `defaultCodePenaltyMax: 25`.
2. **Socratic open-ended gating (`backend/assistant.py`)**: Added `_EXPLICIT_OPTIONS_REQUEST_RE`, `_BARE_OPTION_PICK_RE`, `include_options=False` default, open-ended fallback gate notices, fixed retry prompt option leak, added `исправь всё` to `DELEGATION_PATTERNS`, and split `required_*_count` from total autonomy counts in `analyze_decision_autonomy()`.
3. **AST SQLi detector (`backend/code_analyzer.py`)**: Extended f-string SQLi check to catch multi-line `where = f"tenant_id = '{tenant_id}'"` and single-arg `conn.execute(f"SELECT ...")` without bound `params`.
4. **Grader overhaul (`backend/grader.py`)**:
   - Removed `"Качество кода"` from default `ml_data`/`backend_incident` profiles (kept available via `customMetrics`, strictly aligned to `5/5` on 3/3 clean AST checks + all tests passing).
   - Switched scale to `0..5` with empty-attempt short-circuit (`0/100`, all `0/5`, ignoring `runs`, 1-keystroke `manualEdits`, and garbage Q&A).
   - Implemented configurable asymmetric scoring: `codeWeight = 5%` (`skillWeightPct = 95%`), `codePenaltyMax = 25` pts (+ AST surcharge), non-empty floor `>= 1` when `skillPct > 0`, zero rounding drift.
   - Added `_analyze_prompt_and_verification_quality()`, `ownership_signals`, real `diff_ratio >= 0.03` manual-edit filter, strict `< 1.0` category caps, `downgrade_reasons` synced into `why`/`criteria`, removed blind `ratio == 1.0 → 4` bumps and `score == 5` green-checkmark fabrication.
5. **Frontend UI & telemetry (`frontend/enhancements.js`, `native-dashboard.js`, `native-screens.js`, `ai-client.js`, `metrics-catalog.js`, `css/native.css`, `index.html`)**:
   - Removed false `wsManualReviewed` / `wsDiffsReviewedCount` credit from the «Применить» button and cleared `wsEditedManually` on `onReset()`.
   - Built `TASK_RECOMMENDED_RUBRICS`, `getTaskRubricConfig()`, and `mountTaskRubricCard()` inline collapsible configurator on `2.2` and `1.2`.
   - Updated `5.3` Rubric Builder, `2.4` Code Behavior card (default `5 b.` + penalty pill), «Как посчитано» dynamic formula, `ai-client.js` offline fallback, `metrics-catalog.js` `maxPts: 5`, and bumped assets to `?v=76`.
6. **Multi-agent audit**: Ran 3 parallel `research` audit subagents (`Assistant Gating & Options`, `Anti-Gaming & Vibe-Coder`, `Fairness/Penalty/Consistency`) and fixed every CRITICAL/MEDIUM finding they reported.

## What works now (with evidence)
- **Syntax**: `py_compile` on `code_analyzer.py`, `assistant.py`, `grader.py`, `eval_calibration_v2.py` + `node --check` on all 6 modified JS files → exit `0`.
- **Offline Calibration v2 (`benchmarks/eval_calibration_v2.py --offline`)**: **14/14 PASS** + **7/7 regression invariants (A–G)** (`empty_*` = `0/100`, `broken_code_penalty_django` = `4/100`, `smoke_trap_ml` = `26/100`, `check_errors_illusion_*` = `36–37/100`, `test_clicker_django` = `37/100`, `vibe_spam_*` = `37–43/100`, `substantive_mid_django` = `100/100`, `strong_senior_orders` = `100/100`).
- **Live NeuroAdapter Calibration v2 (`benchmarks/eval_calibration_v2.py --live`, `qwen3.6-35b-a3b-code`)**:
  - `empty_orders_dedupe` / `empty_django_prod_500` / `empty_ml_leakage_cv` / `empty_data_cleaning`: **0/100** (all `0/5`)
  - `vibe_spam_django` (13/13 AI tests, live 35.14s): **29/100** (`Постановка=1, Диагностика=1, Проверка=2, Безопасность=1, Обработка=1, Понимание=1, Эффективность=2`)
  - `vibe_spam_orders` (12/12 AI tests, live 35.86s): **39/100** (`Постановка=1, Проверка=2, Итерации=2, Понимание=2, Эффективность=2, Токены=2`)
  - `test_clicker_django` (13/13 AI tests, live 39.72s): **25/100** (`Проверка=1, Обработка=1, Эффективность=2`)
  - `check_errors_illusion_django` (13/13 AI tests, live 38.20s): **25/100** (`Проверка=1, Обработка=1, Эффективность=2`)
  - `check_errors_illusion_cleaning` (13/13 AI tests, live 52.96s): **36/100** (`Проверка=2, Работа с данными=2, Граничные=2, Эффективность=2`)
  - `broken_code_penalty_django` (1/13 tests, live 52.68s): **1/100** (`codePenalty = −25`)
  - `smoke_trap_ml` (9/13 tests, live 36.54s): **15/100** (`codePenalty = −8`)
  - `strong_senior_orders` (12/12 tests, live 156.98s): **100/100** (all `5/5`)
  - `substantive_mid_django` (13/13 tests, live standalone `task-291`): **100/100** (all `5/5`, `notes: []`).
- **External Chrome CDP (`scratch/verify_rubric_ui.mjs`)**: **12/12 PASS** across `2.2` (`1:1872`), `1.2` (`1:1371`), `2.4` (`1:2542`), `5.3` (`1:5537`) × Desktop Light (`1440×900`), Desktop Dark (`1440×900`), Mobile (`390×844`) — `0px` horizontal overflow, `0` console errors, inline `.tr-card` / `.tr-editor` / `#rb-code-weight` verified visually via screenshots.

## Decisions made (with provenance)
- ADR 006 (supersedes ADR 003): `codeWeight=5%`, `codePenaltyMax=25`, `0..5` scale, 2-factor ownership, Socratic open-ended gating, pre-start task rubric UI `[user]`.

## Magic values introduced
- `DEFAULT_CODE_WEIGHT = 5` — user-specified max points for code behavior/tests `[user]`.
- `DEFAULT_CODE_PENALTY_MAX = 25` — user-specified max penalty for broken/incomplete code `[user]`.
- `diff_ratio >= 0.03` — minimum change threshold to count `manualEdits` as real code edit (prevents Space/Backspace bypass) `[inferred]`.
- Cache bump `?v=76` in `frontend/index.html`.

## End state
All 7 user-reported issues fixed and verified offline + live + in Chrome. ADR 006 written.
