# Session 026 — Incomplete-Task Pros/Cons Conclusions, Default NeuroAdapter, and `django_prod_500` Backend Task

- **Date:** 2026-12-13
- **Branch:** `"R&D"` (committed & pushed to `origin/R&D` as **`97fe32d`**, `0 ahead / 0 behind`)
- **Assets Version:** `?v=28`
- **Session Intent:** Fix incomplete-submission verdicts & per-metric conclusions so pros/cons are always analyzed alongside "requires further work", make department NeuroAdapter (`qwen3.6-35b-a3b-code`) the permanent default LLM across backend & frontend, and add a new backend incident task (`django_prod_500` with PostgreSQL/Django logs, broken migration, SQLi/tenant isolation/NULL bugs, `backend_incident` metric profile, and new metric «Диагностика инцидента»).

## What Changed

1. **Department NeuroAdapter as Permanent Default (`backend/server.py`, `backend/llm_client.py`, `frontend/ai-client.js`, `frontend/enhancements.js`)**
   - Updated `DEFAULT_AI_CONFIG` in `backend/server.py` and `DEFAULT_CONFIG` in `frontend/ai-client.js` to `provider: "neuroadapter"`, `baseUrl: "https://vegastage.ru/neuroadapter/api/generate"`, `model: "qwen3.6-35b-a3b-code"`, `apiKey: ""` (zero-leak: real token stays only in gitignored `backend_config.json` / `LLM_API_TOKEN`).
   - Added `probe_neuroadapter(cfg)` and updated `POST /api/ai/test-connection` to probe NeuroAdapter vs LM Studio cleanly without wiping stored tokens.
   - Made `syncBackendConfig()` authoritative in `frontend/ai-client.js` (writes synced config to `proto_ai_cfg_v2` and `loadConfig()` prefers live backend config over stale `localStorage`).
   - Updated `openLMStudioModal()` (NeuroAdapter first, auto-switching default URL/model on radio change, respecting `locked`, toast for all 3 providers) and `resetDemo()` (also clears `proto_ai_cfg_v2` and re-syncs backend config).

2. **Pros/Cons Conclusions on Incomplete Submissions (`backend/grader.py`, `frontend/ai-client.js`, `backend/server.py`)**
   - Added mandatory `=== ВЫВОДЫ ПРИ НЕПОЛНОМ РЕШЕНИИ (ОБЯЗАТЕЛЬНО) ===` section to `GRADE_SYSTEM_PROMPT`: both `verdict` and every metric's `why` must analyze concrete pros & cons of what the candidate actually did, plus state that the task also requires further work.
   - Updated `heuristic_fallback_metrics()` so every metric emits telemetry-backed `Плюс: ... Минус: ...` analysis (plus incomplete context tail where relevant).
   - Updated fallback `verdict` in `grade_attempt_with_llm()`, `evaluate_attempt_backend()`, and `computeAttemptEvaluation()` (and ensured LLM verdicts on incomplete runs always retain the `"Задача также требует доработки: пройдено X из Y тестов"` note).

3. **New Backend Incident Task: `tasks/django_prod_500/`**
   - Created `billing/views.py` (starter with 4 prod bugs: missing `status_reason` column, f-string SQLi/`O'Reilly` syntax crash, broken `AND/OR is_archived = 0` precedence leaking other tenants, `SUM=None`/`ZeroDivisionError`/missing `400` on empty `tenant_id`), `billing/db.py` (`get_table_columns`), `billing/models.py`, `billing/migrations/0014_add_status_reason.py` (`NOT NULL` without default on 42M rows), `logs/postgres_prod.log`, `logs/django_app.log`, `tests/test_billing.py` (`PgCompatConnection` supporting both `?` and `%s`, 3 visible smoke + 10 hidden tests across `incident_diagnosis`, `security_sql`, `edge_case`), `runner.py`, and `task_spec.json`.
   - Registered `django_prod_500` in `tasks/registry.py` with `get_task_extra_files()` so logs/models/migrations are returned in `/api/task/starter` and passed to `backend/assistant.py` (gated via `hide_spoilers_for_opener` on pure Turn-1 questions so logs/options are not spoiled upfront).
   - Extended `backend/code_analyzer.py` (`sqlite3` stdlib, `"billing"` prefix, `sql_fstring_risk` AST check) and `backend/grader.py` (`BACKEND_INCIDENT_METRIC_SPECS` 8-metric profile, `"Диагностика инцидента"`, `"Безопасность кода"`, `"Обработка ошибок"`, `"django_prod_500"` domain copy, `smoke_trap` on `incident_diagnosis`/`security_sql`, deterministic guardrails & criteria).
   - Wired `django_prod_500`, new metric `"Диагностика инцидента"`, test descriptions, hints, `.log` read-only highlighting (`frontend/code-view.js`), and 4-task catalog cloning (`Все 4`, `Бэкенд 2`, `Данные и ML 2`) into `frontend/metrics-catalog.js`, `frontend/enhancements.js`, `frontend/index.html` (`?v=28`).

## Verification Evidence
- **Syntax**: `python -m py_compile` on all 10 Python files + `node --check` on all 5 JS files → `ALL_SYNTAX_OK` (exit `0`).
- **Deterministic Backend Checks (`verify_step6.py`)**: `ALL_DETERMINISTIC_CHECKS_OK` (exit `0`) — `DEFAULT_AI_CONFIG["provider"] == "neuroadapter"` with empty `apiKey`, `probe_neuroadapter()` `ok: True`, 4 runnable tasks (`7` files for `django_prod_500`), starter fails `< 3/3`, reference passes `3/3` smoke & `13/13` full, SQLi partial triggers `smoke_trap`, `sql_fstring_risk`, and `"Безопасность кода" <= 2`, incomplete `verdict` and all 8 `why` fields contain `Плюс` + `Минус` + `доработ`, decision detection `0` on Turn-1 question and `3/3` on explicit decisions.
- **Live NeuroAdapter (`verify_live_step6.py`)**: `ALL_LIVE_STEP6_OK` (exit `0`):
  - `CONFIG_AND_CONN_OK: neuroadapter qwen3.6-35b-a3b-code`
  - `DJANGO_T1_OK: thinking=10, len=961` (no `lock_timeout` / `OR is_archived` spoiler on Turn 1)
  - `DJANGO_T2_OK: thinking=2, code_len=3730` → `DJANGO_AI_SMOKE_RUN: 3 / 3`
  - `DJANGO_INCOMPLETE_EVAL_SOURCE: Hybrid LLM Judge · qwen3.6-35b-a3b-code` → rich pros/cons verdict + `"Задача требует доработки: пройдено 2 из 13 тестов"` across all 8 `backend_incident` axes.
  - `DJANGO_FULL_EVAL: Hybrid LLM Judge · qwen3.6-35b-a3b-code tests=13/13 score=98 qa=3`
- **Browser E2E (`http://127.0.0.1:8765/index.html?v=28`, subagent `d3ed463f-3438-45ec-92d4-989ddec22149`, `0` console errors)**:
  - Catalog `#screen=1:1246` shows 4 tasks (`Все 4`, `Бэкенд 2`, `Данные и ML 2`), including `Прод упал с 500: инцидент Django + PostgreSQL`.
  - Workspace `#screen=1:3955` shows `qwen3.6-35b-a3b-code · NeuroAdapter` (green `.live` dot), file tree with `billing/`, `billing/migrations/`, `logs/`, `tests/`, crisp log viewer on `logs/postgres_prod.log`, smoke test run `2 из 3`, and chat reply from NeuroAdapter.
  - Incomplete submission → Report `#screen=1:2542` (`final_step_30.png`) shows `Прод упал с 500: инцидент Django + PostgreSQL` (`27 / 100`), all 8 `backend_incident` metrics including «Диагностика инцидента», «Безопасность кода», «Обработка ошибок», and pros/cons + `Требуется доработка` in both verdict and expanded skills.
