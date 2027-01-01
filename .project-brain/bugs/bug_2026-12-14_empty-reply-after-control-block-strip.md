# BUG: Empty AI Reply After Control-Block Stripping
_Filed: 2026-12-14 session 027 | Status: fixed_
_Fixed: 2026-12-14 session 027_

## Symptom
When NeuroAdapter (`qwen3.6-35b-a3b-code`) emitted only `<gate>{...}</gate>` or `<think>...</think>` without visible prose or code, the UI displayed `"Модель не вернула текст ответа — уточните запрос или попробуйте ещё раз."` alongside an amber `pendingDecisions` badge.

## Root cause
1. `run_assistant_turn()` checked `if not full_text.strip():` BEFORE `strip_control_blocks()`, so gate-only outputs skipped the 1-time retry.
2. When a retry still returned empty visible text while `missing_required` decisions existed, `apply_gate()` only appended decision notices when `code` was present.

## Fix
Added `_extract_reply_parts()` and `_build_pending_decisions_prompt()` in `backend/assistant.py`: retry now triggers whenever `not clean_text and not code`, and if visible text is still empty with `pendingDecisions` on a non-opener turn, a neutral decision-gate prompt is synthesized with `gated = True`.

## Verification
- Deterministic unit test (`ALL_DETERMINISTIC_TESTS_OK`): gate-only output triggered retry (`case1_calls=2`); double gate-only output synthesized neutral prompt (`case2_gated=True`); Turn-1 opener did not leak spoilers.
- Live NeuroAdapter turn on `django_prod_500`: returned 825-char decision-gated reply (`pending_count=2`).

## Affected files
- `backend/assistant.py` — `_extract_reply_parts()`, `_build_pending_decisions_prompt()`, `run_assistant_turn()`
