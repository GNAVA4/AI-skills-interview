# Session 050 — 2026-12-20 — Full 9-point grader audit fixes & non-copyable Q&A with paraphrase tracking
← [session_049](./session_049_2026-12-20_incremental-gating-sqli-ast-and-qa-antichat.md)

## Session Intent
Implement all 9 grader & Q&A audit fixes while keeping the AI chat open during Q&A, blocking text copying on Q&A question labels, and detecting retyped/paraphrased Q&A questions asked in the AI chat.

## What actually happened
- **Backend (`backend/grader.py`)**:
  1. `reconcile_metric_criteria()`: at `score == 0`, preserves real `guardrail_reason`/`why` instead of overwriting with `"пустая попытка"`.
  2. `call_lmstudio_judge()`: raised LM Studio `max_tokens` from `3200` to `8192` and `attempts = 2` to prevent silent JSON truncation fallback.
  3. Smooth Q&A ceilings on «Понимание решения»: `avg_qa < 2.0 → max 2`, `< 3.0 → max 3`, `< 4.0 → max 4`, `5/5` only if `avg_qa >= 4.0`.
  4. `_detect_qa_questions_asked_in_chat()`: detects verbatim or retyped/paraphrased Q&A questions asked in the AI chat (avoiding false positives on SQL `?` placeholders); marks matched Q&A answers `0/5` with explicit feedback and caps «Понимание решения».
  5. Subtracted `required_copied_ai_count` from `required_made_by_user` so copied-from-AI plans don't show `3/3` owned decisions.
  6. Extended `manip_chat` caps to ALL active metrics in `final` (including `ml_data` and custom catalog metrics) and derived custom metric fallback from session's core skill average instead of hardcoded `3/5`.
  7. Aligned «Эффективность» with high token burn (`> 20 500 → max 3/5`) and critical AST defects (`sql_fstring_risk`, `except: pass`, broken API `→ max 3/5`).
  8. Added LLM `comprehension_eval` index fallback + `_BILINGUAL_QA_SYNONYMS` normalization in fallback keyword-overlap.
  9. Split «Проверка ответа ИИ» criteria so «Предметная проверка ответа ИИ» and «Проверка граничных случаев» use distinct signals (`audit_qs`/`diff`/`manual_edits` vs `concrete_edge_cases`).
- **Frontend (`frontend/enhancements.js`, `frontend/index.html` `?v=86`)**:
  - Kept AI chat open during Q&A per user instruction; blocked selection/copy/cut/contextmenu on `.cq-question-label` in `openComprehensionModal()`.

## What works now (with evidence)
- `python benchmarks/eval_calibration_v2.py` — `OVERALL: ALL PASS` (14/14, `substantive_mid_django = 100`, `strong_senior_orders = 100`).
- Targeted 9-fix suite — `ALL_9_AUDIT_FIXES_VERIFIED_OK`.
- `node --check frontend/enhancements.js` — exit code 0.

## Files changed
- `backend/grader.py` — all 9 audit fixes.
- `frontend/enhancements.js` — non-copyable `.cq-question-label` in `openComprehensionModal()`.
- `frontend/index.html` — bumped `enhancements.js?v=86`.

## End state
Sessions 049–050 ready for user live verification and commit/push.
