# Session 030 — 2026-12-14 — Systemic Cleanup of Decision Patterns & AI Behavior Across All 4 Tasks
← [previous session](./session_029_2026-12-14_fix-bare-question-mark-signal.md)

## Session Intent
Eliminate all overly broad regex signals across all 4 `task_spec.json` files and fix systemic sources of unnatural/hallucinated AI behavior in `backend/assistant.py` and `backend/grader.py`, then verify with a 44-message 4-task stress suite + live NeuroAdapter checks.

## What Actually Happened
Audited all 4 `task_spec.json` files against 44 tricky/negation/meta messages (found 16 false positives: `срез`, `\bnone\b`, `отсутств`, `вынес`, `минимальн`, `сигнатур` in `orders_dedupe`; `(скобк|приоритет|...|is_archived)` & `expand` in `django_prod_500`; `\.get\(` in `ml_leakage_cv`; `duplicate_tx_id` in `data_cleaning`). Tightened all of them and fixed 5 systemic issues in `assistant.py`/`grader.py`.

## Decisions Made (with provenance)
| Decision | Options | Chosen because | Source |
|---|---|---|---|
| Non-decision turn filtering | Per-regex lookarounds vs `_is_non_decision_turn()` | Central filter catches all questions, uncertainty, and deferrals uniformly across all tasks | `[inferred]` |
| Per-turn option hiding | Turn-1 only vs `show_decision_options` per turn | Prevents unprompted A/B/C questionnaires on Turn 2+ conceptual questions | `[inferred]` |

## What Works Now (with evidence)
- `py_compile` (`backend/assistant.py`, `backend/grader.py`) → `PY_COMPILE_OK`.
- `ALL_SESSION30_STRESS_AND_UNIT_OK`: `0` false positives across 44 stress messages on all 4 tasks, 100% true positives on genuine decision prompts, `apply_gate` rejects hallucinated `<gate>` on questions, `show_decision_options=False` hides A/B/C options, task-specific Rule 3 spoilers, `analyze_decision_autonomy` classifies post-greeting decision as `proactive`, orphan `</think>` stripped in both `assistant.py` and `grader.py`.
- Live NeuroAdapter: `LIVE_1_ML_META` (`decisionsMade=[]`, `code=False`, clean explanation of expanding window) and `LIVE_2_ORDERS_UNCERTAIN` (`decisionsMade=[]`, `code=False`, neutral pros/cons of `[:16]`).

## Files Changed
- `tasks/orders_dedupe/task_spec.json` — tightened `срез`, `\bnone\b`, `отсутств`, `вынес`, `минимальн`, `сигнатур`.
- `tasks/django_prod_500/task_spec.json` — tightened `is_archived`/`скобк`/`приоритет`/`and..or` and `expand`.
- `tasks/ml_leakage_cv/task_spec.json` — tightened `\.get\(`.
- `tasks/data_cleaning/task_spec.json` — tightened `duplicate_tx_id`.
- `backend/assistant.py` — `_is_non_decision_turn()`, `show_decision_options`, `TASK_SPOILER_HINTS`, `apply_gate` substantive check, `analyze_decision_autonomy` fix, orphan `</think>` stripping.
- `backend/grader.py` — orphan `</think>` stripping in `strip_thinking()`.

## Bugs & Insights
- Insights → [universal-non-decision-and-per-turn-option-hiding](../insights/insight_2026-12-14_universal-non-decision-and-per-turn-option-hiding.md)

## End State & Session Intent Check
Achieved and verified. Ready to commit & push to `origin/R&D` on user confirmation.
