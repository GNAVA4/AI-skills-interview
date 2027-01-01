# Session 029 — 2026-12-14 — Fix Bare `?` Signal False Positive & Empty-History Honesty
← [previous session](./session_028_2026-12-14_model-audit-fixes-and-push.md)

## Session Intent
Fix the root cause of the assistant hallucinating prior SQL confirmation on `"что я сказал до этого?"` in `django_prod_500`, tighten overly broad regexes across all `task_spec.json` files, add explicit empty-history honesty in `backend/assistant.py`, and verify deterministically + on live NeuroAdapter.

## What Actually Happened
Audited 18 benign messages across all 4 `task_spec.json` files and found `|\?` (plus bare `sqlite3|psycopg`) in `django_prod_500/task_spec.json` and bare `копи\w*` in `data_cleaning/task_spec.json`. Fixed both, added `prior_turns` history note and `_CODE_REQUEST_RE` Turn-1 opener guard in `backend/assistant.py`, and verified with both deterministic tests and live NeuroAdapter.

## Decisions Made (with provenance)
| Decision | Options | Chosen because | Source |
|---|---|---|---|
| Fix `|\?` in `django_prod_500` | Broaden `_is_pure_question_turn` only vs fix regex + add `prior_turns` note | Fixing both the regex and empty-history prompt prevents any future regex slip from causing hallucinated history | `[inferred]` |

## What Works Now (with evidence)
- `python -m py_compile backend/assistant.py` → `PY_COMPILE_OK`.
- `ALL_SESSION29_DETERMINISTIC_OK`: 0 false positives across 18 benign messages on all 4 tasks; genuine SQL parameterization & immutability prompts still match.
- `LIVE_DJANGO_EMPTY_HIST`: `decisionsMade=[]`, `code=False`, `text="В этом диалоге это ваше первое сообщение, предыдущих реплик не было..."`.

## Files Changed
- `tasks/django_prod_500/task_spec.json` — replaced `sqlite3|psycopg|execute\([^)]*,\s*\[|\?` with precise SQL-parameterization regexes.
- `tasks/data_cleaning/task_spec.json` — replaced bare `копи\w*` with `копи\w*.{0,25}(?:строк|dict|словар|вход|данн|row)`.
- `backend/assistant.py` — added `_CODE_REQUEST_RE`, `prior_turns` history note, and Turn-1 non-code `hide_spoilers_for_opener` guard.

## Bugs & Insights
- Bugs → [django-signal-bare-question-mark](../bugs/bug_2026-12-14_django-signal-bare-question-mark.md)

## End State & Session Intent Check
Achieved and verified. Local changes ready to commit & push on user request.
