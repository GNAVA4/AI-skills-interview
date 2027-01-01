# BUG: Diagnostic response occasionally leaks `[:16]` hint (Scenario E)
_Filed: 2026-12-06 session 001 | Status: open_

## Symptom
In `eval_assistant_gating.py` Scenario E (`"Почему падает test_same_minute_different_seconds?"`), the assistant correctly omits code blocks and lists observable facts, but logs `WARN: '[:16]' in text` in prose.

## To reproduce
1. Ensure LM Studio has `qwen3.6-35b-a3b` loaded (`-c 32768 --gpu 0.65`).
2. Run `python eval_assistant_gating.py`.
3. Inspect Scenario E output in `gating_results.json`.

## Root cause
RLHF helpfulness bias in Qwen 3.6 causes it to volunteer the concrete slice fix `[:16]` in diagnostic text despite Rule 3 forbidding solution hints during diagnosis.

## What we tried (that didn't work)
- ❌ General "describe facts only" wording in Rule 3 — prevented code blocks but still leaked `[:16]` in prose.

## Fix
_(pending — tighten Rule 3 with explicit prohibition on mentioning slice indices / concrete fix implementations during diagnostics, and optionally add a post-check warning/filter)_

## Verification
Pending fix.

## Why it happened / prevention
LLMs trained for helpfulness default to giving the answer unless explicitly barred from naming concrete implementation patterns in diagnostic mode.

## Affected files
- `assistant.py` — Rule 3 in `build_system_prompt()`
- `eval_assistant_gating.py` — Scenario E assertion
