# ADR 002: Decision-Gated AI Executor (`<gate>` + `apply_gate()`)
_Date: 2026-12-06 session 001 | Status: active_

## Context
Compact interview tasks (e.g., `orders/dedupe.py`) are trivially solved in 1 shot by Qwen 3.6 if a candidate types `"сделай всё сам"`, masking lack of competence. Making tasks huge breaks interview time limits.

## Options considered
| Option | Pros | Cons |
|--------|------|------|
| Harder multi-module tasks | Natural difficulty | Candidate lacks time to ramp up on context |
| Prompt-only gating | Simple | LLMs occasionally skip `<gate>`, over-gate optional items, or leak code |
| Dual-layer gating (`task_spec.json` + `<gate>` prompt + deterministic `apply_gate()`) | Blocks code deterministically until required decisions come from user messages | Requires per-task `task_spec.json` & careful regex/semantic detection |

## Decision
Implement «AI is executor, candidate owns decisions» via `task_spec.json` + Rules 0–7 prompt + deterministic `apply_gate()` over user messages only — Source: `[user]`

## Consequences
- ✅ Blocks `"сделай всё сам"` / `"выбери сам"` reliably (`5/5 PASS` in `eval_assistant_gating.py`) and respects explicit wrong choices (`[:13]` with `Риск:` note).
- ⚠️ Adds ~1 700 tok/turn prompt overhead; regex detectors need negative tests for negations.

## Confidence
HIGH — verified by `eval_assistant_gating.py` (5/5 PASS) and live browser E2E.

## Revisit when
Scaling beyond 3–5 tasks where regex `detect_decisions()` becomes brittle and needs an LLM semantic pre-classifier.
