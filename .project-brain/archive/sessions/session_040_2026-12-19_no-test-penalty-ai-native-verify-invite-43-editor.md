# Session 040 — Remove Test-Failure Penalty, AI-Native Chat Verification, Invite Rubric Profile & Interactive 4.3 Score Editor
_Date: 2026-12-19_

## Session Intent
Address 4 direct user corrections from post-Session 039 review:
1. Do not subtract negative penalty points when tests fail — simply award a small configurable code weight (default `5%`) instead of subtracting `−25`.
2. Fix «Проверка ответа ИИ» (and «Понимание решения») so modern AI-native workflows (finding bugs in AI's answer and telling AI how to fix them in chat, WITHOUT manual code edits or diff-review clicks) can score `5/5` with zero artificial caps or red-X checklist items.
3. Add a live metric profile & weights configurator inside the **Invite Candidate wizard (`4.2` Step 2)** with preset profiles and live preview.
4. Restore & make fully interactive the **«Изменить оценку и метрики»** modal (`114:12554`) on the **Recruiter Candidate Report (`4.3`, awaiting decision)** so recruiters can change metric scores (`0–5`), weights, and profile composition with live score recalculation.

## Changes Made
- **`tasks/registry.py`, `backend/grader.py`, `frontend/ai-client.js`, `frontend/enhancements.js`**:
  - Changed `DEFAULT_CODE_PENALTY_MAX` from `25` to `0` across backend & frontend; removed the `"Макс. штраф за провал тестов"` UI inputs from `5.3`, `mountTaskRubricCard`, and the `"Как получился итог"` breakdown note. Formula is now cleanly additive: `Навыки (95%) + Поведение кода и тесты (до 5%) = 100`.
- **`backend/grader.py`**:
  - Expanded `_CODE_AUDIT_Q_RE` to detect AI-native bug-spotting and targeted fix directions in chat (`тут баг`, `у тебя баг`, `замени ... на`, `переделай ... чтобы`, `добавь проверку`, etc.).
  - Updated `GRADE_SYSTEM_PROMPT` with explicit anti-deflation rule: modern strong engineers rarely edit code manually — directing AI to fix specific bugs/edge cases in chat is `4–5/5` verification & understanding.
  - Removed the artificial `diffs_reviewed >= 1 and manual_edits == 0 -> cap 3` guardrail; updated blind test-clicker message & fallback/criteria copy to never demand manual edits or diff-button clicks.
  - Updated `heuristic_fallback_metrics` so `v_score = 5` and `u_score = 5` are achievable purely through chat verification + tests without `manual_edits` or `diffs_reviewed`.
  - Updated `build_metric_criteria` for «Проверка ответа ИИ» and «Понимание решения» so chat-based verification gets green checkmarks.
- **`frontend/js/native-dashboard.js`, `frontend/enhancements.js`, `frontend/css/native.css`**:
  - Upgraded `mountTaskRubricCard(slotEl, taskId, opts)` with `showProfilePresets`, `expandedByDefault`, `title`, and `onChange` callback + `RUBRIC_PROFILE_PRESETS` (`Рекомендованный для задачи`, `Базовый (AI-навыки)`, `Бэкенд и инциденты`, `Данные и ML`, `Мой профиль из конструктора 5.3`).
  - Added all 4 runnable tasks (`orders_dedupe`, `django_prod_500`, `ml_leakage_cv`, `data_cleaning`) to `renderInviteWizard` (`4.2`), mounted the live metric profile & weights configurator inside Step 2 («Настройки приглашения»), added a live «Профиль оценки» summary card to the right preview column, and persisted the chosen rubric on invite submission.
- **`frontend/js/native-engines.js`, `frontend/enhancements.js`, `frontend/css/native.css`, `frontend/index.html`**:
  - Added `reportOverrides` to state and merged overrides in `getEffectiveReport(screenId)`.
  - Implemented `renderEditScoreModal(modalEl)` for overlay `114:12554` («Изменить оценку и метрики»): live `Оценка платформы → Итог команды` banner, profile preset switcher, `+ Добавить метрику`, interactive `0..5` score buttons + weight `%` inputs + `✕` delete + `Выровнять до 100%`, reason textarea, `Сбросить к платформе`, and `Сохранить изменения` (calling `appApi.reloadCurrent()` for instant re-render).
  - Added direct «Изменить метрики и баллы» button to the «Навыки» card header on `4.3` alongside «Изменить оценку» in «Ваше решение».
  - Bumped modified asset versions to `?v=77` in `frontend/index.html`.
- **`benchmarks/eval_calibration_v2.py`**:
  - Removed negative `min_penalty` assertions; added **Invariant H** verifying a chat-only AI-native engineer (`manualEdits=0`, `diffsReviewed=0`) scores `Проверка ответа ИИ == 5/5` and `codePenalty == 0`.

## Evidence
- `python -m py_compile backend\grader.py tasks\registry.py benchmarks\eval_calibration_v2.py` + `node --check` on `ai-client.js`, `enhancements.js`, `native-dashboard.js`, `native-engines.js`: exit `0`.
- `python -u benchmarks\eval_calibration_v2.py --offline`: **14/14 PASS** + **8/8 invariants (A–H) PASS**, `pen=0` across all scenarios.
- External headless Chrome CDP (`verify_invite_and_43_ui.mjs`):
  - `invite_step2_desktop_1440` & `invite_step2_mobile_390`: `ok: true`, `hasDiag: true`, `noPenalty: true`, `overflow: 0`, `errors: []`.
  - `report_43_edit_desktop_1440`: `ok: true`, `scoreChanged: true`, `hasBadge: true`, `hasReason: true`, `overflow: 0`, `errors: []`.
  - Visually verified `invite_step2_rubric.png` and `report_43_edit_modal.png`.
