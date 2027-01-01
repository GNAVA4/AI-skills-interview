# BUG: Qwen 3.6 `<think>` block truncated judge JSON at `max_tokens=2200`
_Filed: 2026-12-06 session 001 | Status: fixed_
_Fixed: 2026-12-06 session 001 (commit 4313f71)_

## Symptom
In 6-scenario `eval_calibration.py` Run 1, profile `2_lazy_failed` fell back to Deterministic Fallback with error: `LLM вернул невалидный JSON (длина ответа: 3154)`.

## To reproduce
1. Set judge `max_tokens = 2200` in `grader.py`.
2. Run `python eval_calibration.py` against `qwen3.6-35b-a3b`.
3. Observe `2_lazy_failed` hitting JSON parse failure and fallback.

## Root cause
Qwen 3.6 generates an internal `<think>...</think>` chain-of-thought before emitting the JSON payload; `max_tokens = 2200` exhausted the completion budget mid-JSON.

## What we tried (that didn't work)
- ❌ Keeping `max_tokens = 2200` with stricter JSON-only wording — reasoning tokens still consumed the budget.

## Fix
Increased judge `max_tokens` from `2200` to `3200` in `grader.py` (well within `32 768` context).

## Verification
Re-ran `python eval_calibration.py`: **6/6 PASS, 0 JSON fallbacks** (`calibration_results.json`, commit `4313f71`).

## Why it happened / prevention
Reasoning models count `<think>` tokens against `max_tokens`. Always budget `>= 3200` output tokens for structured JSON outputs from Qwen 3.6.

## Affected files
- `grader.py` — `max_tokens=3200`
