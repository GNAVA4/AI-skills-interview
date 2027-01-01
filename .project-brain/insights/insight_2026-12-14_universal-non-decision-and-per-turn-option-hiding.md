# INSIGHT: Universal Non-Decision Filtering & Per-Turn Option Hiding Prevent AI Hallucinations
_Filed: 2026-12-14 session 030_
_Category: pattern | llm_

## The finding
Fixing individual regexes in `task_spec.json` is not enough on its own:
1. Any question, uncertainty, or deferral (`"не надо использовать срез [:16]"`, `"я пока не решил, использовать ли coalesce"`) must be filtered BEFORE regex `detect_decisions()` and `apply_gate()`'s `substantive` check via `_is_non_decision_turn()`, unless an explicit commit phrase is present.
2. Even on Turn 2+, dumping A/B/C decision options into the system prompt when the user is only asking a conceptual/meta question causes the LLM to answer with an unprompted questionnaire (`show_decision_options=False` suppresses options on non-code turns).
3. `analyze_decision_autonomy()` must never mark a 180-char friendly AI greeting as `ai_offered_options = True` (only actual option lists/gating count).

## Evidence
- Before cleanup: 16 false positives across 44 stress messages (`orders_dedupe`: 7, `django_prod_500`: 3, `ml_leakage_cv`: 2, `data_cleaning`: 4).
- After cleanup: `ALL_SESSION30_STRESS_AND_UNIT_OK` (`0` false positives across all 44 messages on all 4 tasks) + live NeuroAdapter verified on `ml_leakage_cv` and `orders_dedupe`.

## Action taken
Implemented `_is_non_decision_turn()`, `show_decision_options`, task-specific `TASK_SPOILER_HINTS`, fixed `analyze_decision_autonomy()`, and orphan `</think>` stripping in `backend/assistant.py` and `backend/grader.py`.

## Applies when
Any decision-gated conversational coding assistant with regex/LLM hybrid gating.

## Does NOT apply when
Free-form chat assistants without decision-gating rubrics.
