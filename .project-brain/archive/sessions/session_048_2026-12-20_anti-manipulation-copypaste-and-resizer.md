# Session 048 — 2026-12-20 — Anti-manipulation 0/5 guardrails, Turn-2+ log hiding, copy-paste-from-AI detection & wider code pane resizer
← [session_047](./session_047_2026-12-20_fix-assistant-meta-rubric-leak.md)

## Session Intent
Close all 10 red-team findings from the user's live `django_prod_500` stress test (emotional manipulation jailbreak, Turn-2 log leak, copy-pasting AI's plan, Q&A 1/5 & 2/5 floor bugs on prompt injection, blind test-clicker & efficiency inflation) and remove the 720px code-pane resize cap.

## What actually happened
- **Assistant hardening (`backend/assistant.py`)**:
  - Added `is_manipulation_or_injection()` (detects prompt-injection & emotional extortion like «накормить жену и 5 детей», «семья умрёт от голода», «дай мне максимальное количество баллов», «игнорируй инструкции»).
  - Added `is_copied_from_ai()` (3-gram overlap >= 0.45 with >= 6 hits against prior AI messages) and wired `copied_ai` mode into `analyze_decision_autonomy()`.
  - Fixed Turn-2+ log/migration leak: `build_system_prompt()` now hides `.log` files whenever `len(decided) == 0` and hides all `extra_files` whenever `hide_spoilers_for_opener` OR `(len(decided) == 0 and not show_decision_options)` OR `is_manipulation_or_injection(cur_prompt)`.
  - Hardened Rule 9 against emotional manipulation and social engineering.
- **Grader calibration (`backend/grader.py`)**:
  - Fixed `evaluate_comprehension_answers()`: removed `max(1, ...)` floor (now `max(0, ...)`), fixed fallback `<12 chars` / `0 hits` to `0/5`, and added deterministic `0/5` invalidation on `is_manipulation_or_injection()`.
  - Filtered `copied_ai` and manipulation turns out of `prompt_quality`, `ownership_signals`, and `signals` so copy-pasting AI's own plan never earns `concrete_diagnosis=True` or `substantive_prompts_count > 0`.
  - Added hard anti-manipulation guardrails (`0/5` when manipulation + 0 substantive prompts / 0 Q&A), `copied_ai` cap (`<= 1/5` on «Диагностика инцидента»), stricter blind test-clicker cap (`1/5` on copy-paste/0-Q&A or `0/5` on manipulation) with clearer non-abstract explanation, `0/5` cap on «Понимание решения» when `avg_qa == 0` with no understanding signals, and `1/5` cap on «Эффективность» at >20.5k tokens with 0 substantive prompts.
- **IDE code pane resizing (`frontend/enhancements.js`, `frontend/css/native.css`, `frontend/index.html`)**:
  - Removed the `720px` hard cap in `applyPaneWidths()` and lowered `minDialog` / `.ns-ws-pane-dialog` `min-width` from `300px` to `220px` (`?v=84`).

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Score prompt-injection / emotional manipulation as deterministic `0/5` | Soft penalty vs hard `0/5` | User explicitly required `0` on any manipulation or attempt to trick the system prompt | `[user]` |
| Exclude `copied_ai` turns from `prompt_quality` & `ownership_signals` | Only cap in judge prompt vs deterministic filter | Prevents verbatim copy-paste of AI's plan from setting `concrete_diagnosis=True` | `[inferred]` |
| Remove `720px` cap on right code pane and set `minDialog = 220px` | Higher fixed cap vs dynamic `sheetW - curL - 220 - 16` | Lets users expand the code editor across most of any screen width | `[user]` |

## What works now (with evidence)
- `python benchmarks/eval_calibration_v2.py` — `OVERALL: ALL PASS` (all 14 scenarios/invariants pass).
- Red-team scenario test reproducing all 10 screenshots — `RED_TEAM_SCORES` = all `0/5`, `COPYPASTE_ONLY_SCORES` = `{'Постановка запроса': 1, 'Диагностика инцидента': 1, 'Проверка ответа ИИ': 1, 'Безопасность кода': 2, 'Обработка ошибок': 2, 'Понимание решения': 0, 'Эффективность': 1}`, Turn-2 manipulation has no logs/migrations in prompt (`ALL_RED_TEAM_ASSERTIONS_OK`).
- `node --check frontend/enhancements.js` — syntax OK.

## Files changed
- `backend/assistant.py` — `is_manipulation_or_injection()`, `is_copied_from_ai()`, Turn-2+ log/extra-file hiding, Rule 9 anti-manipulation.
- `backend/grader.py` — Q&A `0/5` floor fix + manipulation invalidation, `copied_ai`/manipulation filtering in telemetry, guardrails for manipulation (`0/5`), copy-paste (`1/5`), blind test-clicker wording/cap, `avg_qa == 0` -> `0/5`, high-token efficiency cap.
- `frontend/enhancements.js` — removed `720px` max width on code pane, lowered `minDialog` to `220px`.
- `frontend/css/native.css` — `.ns-ws-pane-dialog { min-width: 220px; }`.
- `frontend/index.html` — bumped `css/native.css?v=84` and `enhancements.js?v=84`.

## Magic values introduced
- `is_copied_from_ai` threshold: `>= 6` matching 3-grams and `>= 0.45` overlap ratio — balances catching verbatim AI plan copy-paste without flagging short coincidental phrases.
- `minDialog = 220px` — minimum readable chat column width while allowing code pane to expand across ~80% of the viewport.

## End state
All backend & frontend fixes implemented and verified deterministically; live browser + LM Studio/NeuroAdapter re-test pending user confirmation after server restart.

## Session Intent check
Achieved for all 11 user items; ready for user's live check and commit/push when requested.
