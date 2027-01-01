# Session 069 — Two A/B Stratification & Multi-Campaign Tasks + `ab_analytics` Metric Profile
_Date: 2026-12-27_

## Session Intent
Design and implement two new marketing A/B/n experiment splitting & stratification tasks (`ab_campaign_design` greenfield + `ab_splitter_debug` debug_existing) along with the specialized `ab_analytics` metric profile featuring `Дизайн эксперимента и статистика`, and verify starter, reference solutions, grader, security sandbox, and JS syntax.

## What Changed
1. **New greenfield task `tasks/ab_campaign_design/`** (*«Запуск A/B/n-кампании: стратификация и сплит»*, Данные и ML, Средняя, `greenfield_code`, `ab_analytics`):
   - `experiments/allocator.py` — clean contract `allocate_ab_campaign(users, reservations, campaign)` (no spoilers).
   - `experiments/stats.py` (read-only stdlib helpers: `stable_hash_unit`, exact `chi2_srm_test` via incomplete gamma series/Lentz CF for arbitrary `df` up to 25+ groups, `max_pairwise_smd`, `max_categorical_share_diff`, `quantile_bin_edges`, `assign_quantile_bin`).
   - `tests/test_allocator.py` (3 visible smoke + 8 hidden evaluation tests: reservations/holdout/channel/cooldown/dedupe, heavy-tail LTV balance, unequal A/B/C weights + SRM, 25-group factorial matrix with rare strata, underpowered `min_group_size`, orthogonal salts, empty/all-excluded, None features).
   - `runner.py` (sandboxed two-tier subprocess runner) and `task_spec.json` (3 required decisions + 1 optional + 3 Q&A comprehension questions).
2. **New debug task `tasks/ab_splitter_debug/`** (*«Аудит мульти-кампанийного A/B-сплиттера»*, Данные и ML, Сложная, `debug_existing`, `ab_analytics`):
   - `experiments/splitter.py` — realistic multi-campaign splitter `plan_campaigns_split(users, reservations, campaigns)` with production defects matching audit log symptoms and zero `# БАГ` spoilers.
   - `logs/ab_audit.log` (read-only incident audit report: expired reservations false drops, global holdout leak, simultaneous exclusive VIP overlap, A/B/C weights ignored + fake equal-weight SRM, 25-group rare-strata skew, LTV SMD=0.41, orthogonal layer correlation, missed underpowered check, `_stratum` mutation).
   - `experiments/stats.py` (read-only), `tests/test_splitter.py` (3 visible smoke + 8 hidden tests), `runner.py`, `task_spec.json`.
3. **New metric profile `ab_analytics` & metric `Дизайн эксперимента и статистика` (20%)**:
   - `tasks/registry.py`: registered `ab_analytics` profile (sum=100%) and both tasks (total 8 runnable tasks).
   - `backend/db.py`: added `"Дизайн эксперимента и статистика": "experiment_design"` slug and `ab_analytics` system preset seeding.
   - `backend/grader.py`: added `AB_ANALYTICS_METRIC_SPECS`, `_get_task_domain_copy()` for both task IDs, 2-factor deterministic calibration & tiered-hint guardrails for `Дизайн эксперимента и статистика`, fallback rubric, LLM judge `ab_analytics` instructions, and `_build_metric_checks()`.
   - `backend/code_analyzer.py`: added `"experiments"` to `allowed_local_prefixes` and fixed SQLi f-string false positive where `ast.unparse(f"{salt}:{u['user_id']}")` triggered `"{` on the opening f-string delimiter without any SQL keyword/clause.
   - `frontend/metrics-catalog.js`, `frontend/enhancements.js`, `frontend/js/native-dashboard.js`, `frontend/js/native-screens.js`, `frontend/index.html` (`?v=102`): added metric card, L1/L2/L3 hints, catalog search entries, preset dropdown options, task cards, and Invite Wizard entries for both tasks.
4. **Security & regression suite update**:
   - `benchmarks/test_db_auth_security.py`: updated `test_all_8_runners_scrub_parent_env_secrets` from 6 to 8 runners and added `experiments.stats` local import check.

## Verification Evidence
- `node --check` on `frontend/metrics-catalog.js`, `frontend/enhancements.js`, `frontend/js/native-dashboard.js`, `frontend/js/native-screens.js`: `ALL_JS_SYNTAX: PASS`.
- Registry & starter verification:
  - `list_runnable_tasks()` → 8 tasks; `TestHiddenEvaluation` absent from browser payloads; `recommendedMetrics` sum = 100%.
  - `ab_campaign_design` starter: `0/3` smoke, `0/11` all (`NotImplementedError`).
  - `ab_splitter_debug` starter: `2/3` smoke, `2/11` all (`test_no_input_mutation` fails).
- Reference solutions + AST analyzer + offline hybrid grader verification:
  - `REF ab_campaign_design`: `11/11` PASS, `code_quality=5/5` (`stdlib_only=True`, `api_preserved=True`, `issues=[]`), `grader`: `score=100`, `skillPct=100`, `axes=7`, `Дизайн эксперимента и статистика = 5/5`, `decisions=3/3`.
  - `REF ab_splitter_debug`: `11/11` PASS, `code_quality=5/5` (`stdlib_only=True`, `api_preserved=True`, `issues=[]`), `grader`: `score=100`, `skillPct=100`, `axes=7`, `Дизайн эксперимента и статистика = 5/5`, `decisions=3/3`.
  - SQLi AST detector check: `f"AND tenant_id = '{tenant_id}'"` → `sql_fstring_risk=True`; `f"{salt}:{u['user_id']}"` → `sql_fstring_risk=False`.
- `python -m unittest benchmarks/test_db_auth_security.py -v`: **16/16 OK** (`4.227s`), confirming all 8 task runners scrub parent environment secrets.

## Notes
- Changes are local and uncommitted on `main` (ready for user review / commit & push on request).
