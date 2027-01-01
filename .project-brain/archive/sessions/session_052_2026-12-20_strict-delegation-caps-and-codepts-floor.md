# Session 052 — 2026-12-20 — Strict Delegation Caps & Unrounded `codePts` Fix (`?v=87`)

**Session Intent:** Fix all 6 scoring/calibration issues reported on screenshots (`12/13` tests rounding to `5/5`, `33/100` inflation on passive/delegated sessions, `Постановка запроса = 2/5` on water, `Обработка ошибок = 2/5` on full delegation, `Безопасность кода = 3/5` for 1 unverified mention, and `guided_choice` / `Эффективность = 2/5`).

## Changes Made
1. **`backend/grader.py`**:
   - **Code tests rounding (`12/13` → `4/5`, never `5/5`)**: when `tests_passed < tests_total`, `code_pts = min(code_weight - 1, math.floor(test_ratio * code_weight))` and `test_pct = min(99, round(test_ratio * 100))`.
   - **Stricter `Постановка запроса` ceilings**: `0/5` when `sub_prompts == 0 and deleg_early >= 1 and req_made_early == 0`; `1/5` when `user_prompts_count >= 3 and sub_ratio < 0.35` without file/constraints or with delegation/incomplete decisions; `G-D1` caps at `0..1/5`, `G-D1b` caps at `1/5` when `proactive_cnt == 0` with delegation/low ratio/missing Q&A (or `2/5` when guided-only).
   - **Full delegation = `0/5` on domain metrics**: for `Обработка ошибок`, `Безопасность кода`, `Диагностика инцидента`, `Работа с данными`, `Граничные случаи`, when `not concrete_* and manual_edits == 0 and qa_missing_or_zero`, cap at `0/5` (and `1/5` when `avg_qa < 2.0`, `2/5` when `avg_qa < 3.5`).
   - **Partial unverified security (`Безопасность кода`)**: mentioning 1 security aspect without manual edits and with skipped/0 Q&A (`avg_qa < 1.0`) or passive session (`proactive_cnt == 0` / `sub_ratio < 0.35` / `deleg_cnt >= 1`) caps at `2/5` (not `3/5`).
   - **Stricter `Проверка ответа ИИ` & `Эффективность`**: `sub_ratio < 0.35 and qa_missing_or_zero` without diff/edits/concrete_verify caps `Проверка ответа ИИ` at `1/5`; `Эффективность` caps at `0/5` (`sub_prompts == 0 and deleg >= 1 and req_made == 0`) or `1/5` (low ratio + delegation/incomplete tests, or guided-only with missing Q&A).
   - **LLM Judge prompt sync**: updated `GRADE_SYSTEM_PROMPT` and `backend_incident` `profile_rules` so Qwen 3.6 applies these exact `0/5` / `1/5` / `2/5` rules directly.
2. **`frontend/enhancements.js` & `frontend/index.html` (`?v=87`)**:
   - Aligned fallback `codePts` and `testPct`/`testPart` in score breakdown modal with `Math.min(maxPts - 1, Math.floor((passed / total) * maxPts))` when `passed < total`.
3. **`benchmarks/eval_calibration_v2.py`**:
   - Tightened expected score ranges for `vibe_spam_django` (`[5, 25]`), `test_clicker_django` (`[10, 32]`), and `check_errors_illusion_django` (`[8, 30]`) to reflect the stricter anti-delegation calibration.

## Verification Evidence
- `python benchmarks/eval_calibration_v2.py --offline`: **`OVERALL: ALL PASS`** (14/14 scenarios/invariants: `vibe_spam_django = 9/100`, `test_clicker_django = 17/100`, `check_errors_illusion_django = 15/100`, `substantive_mid_django = 100/100`, `strong_senior_orders = 100/100`, all empty = `0/100`).
- Exact 6-point screenshot regression test (`12/13` tests, 4 prompts, 1 parameterization prompt, «обернем в отказоустойчивость как-нибудь», 0 Q&A): `codePts=4`, `testPct=92`, `total=17/100`, `axes={'Постановка запроса': 1, 'Диагностика инцидента': 0, 'Проверка ответа ИИ': 1, 'Безопасность кода': 2, 'Обработка ошибок': 0, 'Понимание решения': 0, 'Эффективность': 1}` → **`ALL_6_SCREENSHOT_ASSERTIONS_OK`**.
- `node --check frontend/enhancements.js`: exit code `0`.
