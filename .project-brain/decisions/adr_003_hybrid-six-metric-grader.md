# ADR 003: 6-Metric Hybrid Grader with `task_profile` and Transparent Guardrails
_Date: 2026-12-06 session 001 | Status: active_

## Context
Pure LLM judging suffers from inflation (high scores for green tests via auto-agent) and ceiling compression (`3_average_mid` scored `91%`), while rigid heuristics penalize 1-shot mastery or tasks without pre-run tests (`greenfield_code`, `no_tests`).

## Options considered
| Option | Pros | Cons |
|--------|------|------|
| Pure deterministic formula | Zero latency, reproducible | Cannot judge reasoning quality or prompt clarity |
| Pure LLM-as-a-Judge | Flexible | Sycophancy, ceiling compression, token gaming, JSON truncation |
| 3-layer hybrid grader (`extract_telemetry` → Qwen 3.6 `T=0.05` → transparent guardrails) | Combines real evidence with bounded LLM judgment; fair across 3 `task_profile` modes | Needs regression calibration suite on prompt edits |

## Decision
Use 3-layer hybrid grader across 6 weighted metrics (`20/25/20/15/10/10%`), `67%/33%` skill/test split (`100%` skills for `no_tests`), `max_tokens=3200`, `G-D1..G-D3`, and `TOKEN_BRACKETS=(5500, 9000, 14000, 20500)` — Source: `[user]` + `[inferred]`

## Consequences
- ✅ `6/6 PASS` in `eval_calibration.py` (`22%` passenger/lazy, `33%` delegator, `86%` mid, `100%` 1-shot & no-tests), 0 JSON fallbacks.
- ⚠️ `TOKEN_BRACKETS` must be recalibrated when adding tasks with very different prompt sizes.

## Confidence
HIGH — verified on 6 live profiles via `eval_calibration.py`.

## Revisit when
Adding a second task profile or separating judge model from assistant model.
