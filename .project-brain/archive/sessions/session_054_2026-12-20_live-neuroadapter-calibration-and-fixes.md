# Session 054 — 2026-12-20 — Live NeuroAdapter Calibration (8 Scenarios) & Post-Audit Fixes

**Session Intent:** Run 2 live NeuroAdapter (`qwen3.6-35b-a3b-code`) evaluator subagents across 4 user scenarios + Turn 1–2 assistant gating for both `wallet_concurrency` and `demand_forecast`, and fix every calibration anomaly discovered.

## Live Evaluation Results (`NeuroAdapter · qwen3.6-35b-a3b-code`, `use_llm=True`)
- **`wallet_concurrency`**:
  - Assistant Turn 1–2: **PASS** (0 log leaks, 0 meta-rubric/ID leaks, `modelGateCompliant=True`).
  - Grader S1..S4: **9 → 32 → 83 → 100** (all 4 live `Hybrid LLM Judge`, 0 fallbacks; AI-native Senior `manualEdits=0` = `100/100`).
- **`demand_forecast`**:
  - Assistant Turn 1–2: **PASS** (0 log leaks, 0 meta-rubric/ID leaks, `modelGateCompliant=True`).
  - Grader S1..S4: **12 → 43 → 82 → 100** (all 4 live `Hybrid LLM Judge`, 0 fallbacks; AI-native Senior `manualEdits=0` = `100/100`).

## Fixes Applied from Live Audit
1. **`backend/grader.py`**: eliminated `django_prod_500` text leaks (`SQLi`, `O'Reilly`, `COALESCE`, `tenant_id`) from `wallet_concurrency` Judge prompt `profile_rules`, guardrail notes, `heuristic_fallback_metrics`, and `build_metric_criteria()` via `_get_task_domain_copy("wallet_concurrency")`.
2. **`tasks/demand_forecast/task_spec.json`**: removed overly broad `"не\\s+мутир|копи\\w*.{0,25}stores_df"` from `cold_start_and_moq.signals` (preventing false-positive decision credit when cold-start wasn't mentioned) and tightened `q_demand_stockout_spiral` / `q_demand_asymmetric_vs_r2` rubrics to require both halves for 4–5/5.

## Verification Evidence
- Zero forbidden `django_prod_500` tokens (`SQL`, `O'Reilly`, `COALESCE`, `tenant_id`) in `wallet_concurrency` output + `cold_start_and_moq` no longer triggers on non-mutation → **`DEMAND_SIGNAL_AND_WALLET_COPY_OK`**.
- `python benchmarks/eval_calibration_v2.py --offline`: **`OVERALL: ALL PASS`**.
