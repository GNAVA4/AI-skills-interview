# Session 049 — 2026-12-20 — Incremental bug-by-bug assistant mode, SQLi AST false-positive fix, AI-copied Q&A detection & modal scroll preservation
← [session_048](./session_048_2026-12-20_anti-manipulation-copypaste-and-resizer.md)

## Session Intent
Fix 6 live QA issues: AI-copied Q&A detection, weight modal scroll jump, truncated Q&A fallback rubric text, false-positive SQLi f-string flag on safe parameterized `WHERE {where_clause}`, and incremental bug-by-bug fixing without spoiling undiscovered bugs.

## What actually happened
- **SQLi AST false positive (`backend/code_analyzer.py`)**:
  - Removed `"where_clause"` from the unsafe f-string trigger; now flags `sql_fstring_risk = True` only when a SQL f-string interpolates quoted expressions (`'{`/`"{`) or user input variables (`tenant_id`, `status`, `user_id`, etc.) directly, so safe parameterized `f"SELECT ... WHERE {where_clause}"` + `conn.execute(sql, params)` no longer falsely drops «Безопасность кода» to `2/5`.
- **Incremental bug-by-bug assistant mode (`backend/assistant.py`)**:
  - Added `incremental_mode` when candidate has made `>= 1` required decision and is NOT delegating (`not is_delegation(cur_prompt)`): `build_system_prompt()` instructs the AI to apply ONLY the decided fix and NOT spoil undiscovered bugs; `apply_gate(..., allow_incremental=True)` permits the scoped code patch (still blocking `0`-decision or delegation prompts); suppressed `pendingDecisions` spoiler badge during incremental turns.
- **AI-copied Q&A detection & untruncated feedback (`backend/grader.py`)**:
  - Passed session `ai_texts` into `evaluate_comprehension_answers()`; verbatim copies from the session's AI chat score `0/5` with explicit feedback (`"Ответ дословно скопирован из чата с ИИ-помощником в этой сессии"`), tracked in `manipulation_signals.copied_ai_qa_count`, and cap «Понимание решения» to `0–1/5`.
  - Removed `rubric[:110]` and `rubric[:120]` slices that cut Russian words mid-word (e.g. `из-за кот`).
- **Weight modal scroll preservation (`frontend/enhancements.js`, `frontend/index.html` `?v=85`)**:
  - Saved and restored `scrollTop` of `.es-modal-card`, `.es-list`, `#overlay-layer`, and `window.scrollY` around `modalEl.innerHTML = ...` in `enhanceEditScoreModal`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Allow incremental 1-bug-at-a-time patches once `>= 1` required decision is made (unless delegating) | Block until all 3 decisions vs incremental scoped patches | Real engineers fix 1 bug at a time; forcing all 3 upfront spoiled undiscovered bugs | `[user]` |
| Flag Q&A copied from session AI chat as `0/5` | Only warn vs `0/5` + cap | Candidate minimized Q&A modal and asked the same AI chat | `[user]` |

## What works now (with evidence)
- `python benchmarks/eval_calibration_v2.py` — `OVERALL: ALL PASS` (14/14).
- Deterministic assertions: safe `WHERE {where_clause}` (`sql_fstring_risk=False`), unsafe f-strings (`True`), incremental Turn-1 parameterization (`gated=False`, `code` allowed, other bugs hidden), delegation follow-up (`gated=True`), Q&A copied from AI chat (`0/5`), full untruncated rubric string.
- `node --check frontend/enhancements.js` — exit code 0.

## Files changed
- `backend/code_analyzer.py` — tightened AST `sql_fstring_risk` check to avoid false positives on safe structural `WHERE {where_clause}`.
- `backend/assistant.py` — added `incremental_mode` & `allow_incremental` in `build_system_prompt()`, `apply_gate()`, `run_assistant_turn()`.
- `backend/grader.py` — added `ai_texts` copy-paste detection in `evaluate_comprehension_answers()`, `copied_ai_qa_count` guardrail, removed `rubric[:110]` / `rubric[:120]` truncation.
- `frontend/enhancements.js` — preserved scrollTop across `render()` in `enhanceEditScoreModal`.
- `frontend/index.html` — bumped `enhancements.js?v=85`.

## Magic values introduced
- None.

## End state
All 6 fixes implemented and verified offline; ready for live re-test and commit/push when user requests.
