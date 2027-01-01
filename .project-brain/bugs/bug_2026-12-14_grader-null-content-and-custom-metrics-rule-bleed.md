# BUG: Grader Null Content, Prose-Brace JSON Failure & Custom-Metrics Rule Bleed
_Filed: 2026-12-14 session 028 | Status: fixed_
_Fixed: 2026-12-14 session 028_

## Symptom
1. `call_lmstudio_judge()` could raise `TypeError: object of type 'NoneType' has no len()` if an OpenAI/llama.cpp response returned `"content": null`, or `ValueError`/`TypeError` on non-numeric score strings (`"4/5"`, `None`).
2. `extract_json_object()` failed if prose before JSON contained `{...}` or if `<think>` was unclosed before JSON.
3. Passing `customMetrics` on `orders_dedupe` injected `django_prod_500` PostgreSQL/SQLi rules (`COALESCE`, `O'Reilly`, `Безопасность кода`) into the judge prompt.
4. Partial LLM JSON omitting a metric key could crash or leave empty `why`/`evidence`/`todo` fields.

## Root cause
`extract_json_object` used `find("{")..rfind("}")`, `call_lmstudio_judge` used `if metric_profile == "ml_data": ... else: <backend_incident>`, and `grade_attempt_with_llm` did not normalize missing/non-dict metrics against `heuristic_fallback_metrics`.

## Fix
- Added `_safe_score()`, unclosed `<think>` handling in `strip_thinking()`, `JSONDecoder.raw_decode()` scanning in `extract_json_object()`, null-safe `content` reading, explicit `elif metric_profile == "backend_incident":`, `"checks"` in 8-metric schema, and per-metric fallback backfill in `grade_attempt_with_llm()` (`backend/grader.py`).

## Verification
`ALL_SESSION28_DETERMINISTIC_OK` (exit 0) and live NeuroAdapter check `LIVE_SESSION28_OK` (commit `843e73a`).

## Affected files
- `backend/grader.py`
