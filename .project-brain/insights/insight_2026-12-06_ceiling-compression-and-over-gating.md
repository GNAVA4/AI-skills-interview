# INSIGHT: Prompt-only gating & judging fail via Ceiling Compression and Over-gating
_Filed: 2026-12-06 session 001_
_Category: pattern | workflow_

## The finding
Live benchmarks on Qwen 3.6 exposed two mirror prompt failure modes that only surfaced on realistic mid-tier / edge cases:
1. **Ceiling Compression**: without an explicit `4 ≠ 5` rule, the judge gave `3_average_mid` `91%` skills (`5/5` on verification/efficiency just for green tests). Adding `4 ≠ 5` dropped it to `83–86%`.
2. **Over-gating**: without Rule 4 explicitly separating *required* vs *optional* decisions, Scenario D failed because the assistant refused to emit code until optional items (`missing_created_at`, `code_structure`) were answered; and Scenario A omitted `<gate>` until Rule 0 required it at char 0.

## How we found it
Automated regression runs of `eval_calibration.py` and `eval_assistant_gating.py` against live Qwen 3.6.

## Evidence
- `eval_assistant_gating.py`: Run 1 had Scenario D `FAIL` and Scenario A `modelGateCompliant=False` → after Rules 0 & 4: **5/5 PASS**.
- `eval_calibration.py`: Run 1 gave `3_average_mid` `91%` (out of `64..86%` corridor) → after `4 ≠ 5` rule: **6/6 PASS** (`86%`).

## Action taken
Locked both rules into `assistant.py` and `grader.py`, paired with deterministic Python guardrails (`apply_gate()`, `apply_calibration_guardrails()`).

## Applies when
Any LLM-as-a-Judge rubric or decision-gated coding assistant prompt.

## Does NOT apply when
Pure deterministic grading with no LLM in the loop.
