# BUG: Bare `|\?` in `django_prod_500/task_spec.json` Matched Every Question Mark
_Filed: 2026-12-14 session 029 | Status: fixed_
_Fixed: 2026-12-14 session 029_

## Symptom
In a brand-new `django_prod_500` dialog, asking `"что я сказал до этого?"` caused the assistant to reply: *"Вы подтвердили решение по безопасности SQL и изоляции тенантов..."* and dump A/B/C options for the remaining two decisions.

## Root cause
1. `tasks/django_prod_500/task_spec.json` (`sql_security_and_isolation.signals`) contained `"sqlite3|psycopg|execute\\([^)]*,\\s*\\[|\\?"`. The trailing `|\\?` matched the literal `?` character in ANY question (`"что я сказал до этого?"`, `"как дела?"`, etc.).
2. `detect_decisions()` skipped `_is_pure_question_turn()` only for known question-opener prefixes (`что такое`, `как работает`, ...), so `"что я сказал до этого?"` passed through, matched `?`, and injected `ПРИНЯТО кандидатом: «что я сказал до этого?»` into the system prompt. The LLM trusted the system prompt over empty chat history.
3. Also found bare `копи\\w*` in `tasks/data_cleaning/task_spec.json` matching `"можешь скопировать условие?"`.

## Fix
- Replaced `sqlite3|psycopg|execute\([^)]*,\s*\[|\?` with precise SQL-parameterization regexes in `tasks/django_prod_500/task_spec.json`.
- Replaced bare `копи\w*` with `копи\w*.{0,25}(?:строк|dict|словар|вход|данн|row)` in `tasks/data_cleaning/task_spec.json`.
- Added `_CODE_REQUEST_RE`, broadened `hide_spoilers_for_opener` for Turn-1 non-code messages, and added `prior_turns` empty-history honesty instruction in `backend/assistant.py`.

## Verification
- Deterministic audit across all 4 tasks (`ALL_SESSION29_DETERMINISTIC_OK`): 0 false positives across 18 benign messages; genuine SQL parameterization prompts still match.
- Live NeuroAdapter on `django_prod_500` with `history=[]`, prompt `"что я сказал до этого?"`: `decisionsMade: []`, `text`: `"В этом диалоге это ваше первое сообщение, предыдущих реплик не было..."`.

## Affected files
- `tasks/django_prod_500/task_spec.json`
- `tasks/data_cleaning/task_spec.json`
- `backend/assistant.py`
