---
id: session_20270102-032908_199d
type: session
date: 2027-01-02
tags: [qa, audit, bugfix, design, landing, v104]
---

# Session 071 — Multi-Agent Audit, Backend/Frontend Bugfixes (`?v=104`) & 5 Anti-AI-Slop Landing Page Artifacts

## Task Intent
Audit the entire project through multiple parallel subagents (backend, frontend, memory/history, live browser QA on guest + authenticated screens) + `diff-reviewer`, fix confirmed bugs/duplicates/copy bloat, research top anti-AI-slop design skills (`impeccable`, Anthropic `frontend-design`, `ui-ux-pro-max`, `taste-skill`) & dev-platform patterns, and deliver 5 distinct standalone interactive HTML landing-page artifacts.

## What Was Found & Fixed (`?v=104`)
### Backend & Runners
1. **`backend/grader.py`**: Added missing A/B analytics domain tokens (`стратиф`, `srm`, `smd`, `ltv`, `holdout`, `квантил`, `sha256`, `соль`, `power_check`, `underpowered`, `ab_audit`, `allocator`, `splitter`, etc.) to `_CONCRETE_TECH_TOKEN_RE`, `_CONCRETE_DIAGNOSIS_RE`, `_CONCRETE_ERROR_HANDLING_RE`, and `_BILINGUAL_QA_SYNONYMS` (previously caused false-low caps on `ab_campaign_design` & `ab_splitter_debug`); filtered non-billable failed AI turns before passing `messages` to `call_lmstudio_judge` and `all_ai_texts_eval`.
2. **`backend/db.py`**: Fixed `ensure_demo_showcase(reset=True)` to delete demo `attempts` before `DELETE FROM teams` (previously orphaned `att_demo_*` via `ON DELETE SET NULL` and wiped demo scores/radar on reset).
3. **`backend/assistant.py`**: Tightened `_AI_OPTIONS_LIST_RE` so numbered open-ended Socratic questions (`1. ...?\n2. ...?`) no longer latch `ai_offered_options = True`; gated `incremental_mode` on `show_decision_options` so pure questions/off-topic messages after ≥1 decision don't dump full code.
4. **`backend/server.py`**: Added explicit `(BrokenPipeError, ConnectionResetError, ConnectionAbortedError)` handling in `_handle_ai_chat_sse` (prevents dead-socket stub fallback & phantom token billing on abort); filtered failed AI turns from interview history; blocked stateless bypass of active interviews when `attemptId` is omitted (via `JOIN candidates c ON c.id = i.candidate_id`).
5. **`backend/attempts.py`**: Atomic `UPDATE attempts SET status = 'submitted' ... WHERE status IN ('in_progress', 'comprehension')` with `dict` `rowcount` check (`409` on concurrent double-submit) and `try/except` status rollback on grading error; atomic `seq` subquery inside `db.batch()` in `record_attempt_chat_turn` without clobbering newer autosaved `current_code`.
6. **`backend/hiring.py`**: Tightened `_EMAIL_RE` (`\.[^@\s]{2,}$`), safe numeric parsing (`400` instead of `500`), stopped 1:N re-invite from overwriting existing candidate's real name with `"Кандидат (CODE)"` when blank.
7. **`tasks/*/runner.py` (all 8)**: Added `"duration"` & `candidate_code or ""` to `wallet_concurrency` and `demand_forecast` (fixes `4/4 · undefined`); guarded `json.loads` across all 8 runners with whitespace-safe error extraction against `sys.exit(0)` + non-JSON/whitespace stdout.
8. **`benchmarks/test_db_auth_security.py`**: Added repo root to `sys.path` so `python benchmarks/test_db_auth_security.py` runs without `PYTHONPATH=.`.

### Frontend, UX & Copy
9. **`frontend/app.js`**: Added `{ force: true }` to `navigateTo` (fixes silent no-ops on same-screen report switching, hiring decisions, attempt history, profile save, demo reset); stripped leaked Figma numbers (`1.1 `, `4.3 `, etc.) from `document.title`.
10. **`frontend/ai-client.js`**: Deferred `/api/ai/config` sync until authenticated (eliminated `401 Unauthorized` on every unauthenticated guest load).
11. **`frontend/js/native-dashboard.js`**: Added `activeTeamId`/`activeTeamRole` in `getProfile()` (resurrected `"Команда найма"` in Profile `6.1`); fixed 3-state `"system"` theme switcher; fixed Russian pluralization (`ruPlural`); fixed doubled `Команда «Команда «Заказы» (Демо)»` via `formatTeamPhrase`; updated Task Bank (`5.1`) to show all 8 real tasks (removing hardcoded 4 + fake `12`) and preselect task on `"Пригласить"`; condensed 3x repeated Step 3 Invite Wizard copy; updated Help (`6.2`) scoring formula from outdated `⅔ / ⅓` to real `95% / 5%` (ADR 006); aligned `bankMeta` & `django_prod_500` title.
12. **`frontend/js/native-engines.js`**: Wired `{ force: true }` on sibling task switch, task history switch, and decision actions; fixed `#ns-sib-menu` alignment (`left:0` instead of `right:0` so dropdown no longer clips behind sidebar); fixed `openTaskHistoryModal` navigation fallback and metric pluralization.
13. **`frontend/enhancements.js`**: Fixed `.cv-tab-btn` → `.cv-diff-tab, .cv-tab-btn` selector (restores manual diff-review telemetry); fixed `#ws-mode-menu` outside-click handler & composer listener leak; exported `reloadCurrent` & `navigateTo`; added `opts.readOnly` on `mountTaskRubricCard` (hides rubric edit button on guest `1.2`); removed leaked `(5.3)`, `Профиль: greenfield_code`, and stale `30`/`31` metric counts (now dynamic `34`).
14. **`frontend/js/native-screens.js`**: Synced guest task specs (`data_cleaning`, `ml_leakage_cv`, catalog meta) with real runnable tasks; synced guest theme toggle with `state.themeMode`; fixed `"0 задач"` pluralization; fixed missing space before inline auth links (`&nbsp;`); aligned `1.5` forgot-password copy; read-only rubric on `1.2`.
15. **`frontend/css/native.css`, `frontend/styles.css`, `frontend/index.html`**: Moved `#proto-toast` to `bottom: 20px` (never covers top header/logo); responsive workspace pane widths `clamp(230px, 21vw, 300px)` / `clamp(320px, 36vw, 580px)` (prevents `Завершить` clipping on 1024–1440px); fixed `.tr-pill strong` faux-bold strikethrough (`font-weight: 500` + loaded `IBM Plex Mono:wght@400;500;600`); aligned all assets to `?v=104`.

## Design Research & 5 Landing Page HTML Artifacts
- Audited why Session 056's 5 theme-skin templates (`Editorial Atelier`, `Nordic Bento`, `Frosted Glass`, etc.) fell flat and applied anti-AI-slop rules from `impeccable`, Anthropic `frontend-design`, `ui-ux-pro-max`, and `taste-skill` plus CoderPad/Linear/Woven/Mercor/Vercel patterns.
- Created 5 architecturally distinct standalone interactive HTML artifacts in the conversation artifact dir:
  1. `landing_1_live_workbench.html` — Живой стенд (Product-as-Hero, matte-graphite + steel-blue, Light/Dark toggle, 3-scenario live IDE preview)
  2. `landing_2_editorial_manifesto.html` — Инженерный доклад (Editorial Split, crisp hairline rules, Before/After diff, interactive 01–03 spread)
  3. `landing_3_command_catalog.html` — Каталог-инструмент (Linear/Raycast Master-Detail workbench with live sticky Task Inspector)
  4. `landing_4_dual_track_arena.html` — Два входа: Инженер и Найм (Dark charcoal role-adaptive hero + Score Anatomy 86/100)
  5. `landing_5_blueprint_minimal.html` — Технический чертёж (Vercel/Swiss continuous 1px grid + live interactive sandbox test runner)

## Verification Evidence
- `python benchmarks/test_db_auth_security.py` → **16/16 PASS** (4.05s, no `PYTHONPATH` needed).
- `node --check` on all 6 modified JS files → **exit 0**.
- Targeted Python regressions (`ALL_TARGETED_CHECKS_PASS` & `ALL_DIFF_REVIEW_BLOCKERS_VERIFIED_PASS`) → **PASS** (A/B tokens, Socratic numbered list, whitespace/`sys.exit(0)` runners, `duration` key, demo reset preserving 4 linked attempts, `_has_active_interview_for_task` JOIN SQL, atomic `409` double-submit + rollback on grader exception).
- Live browser re-verification on `http://127.0.0.1:8765/index.html` → **10/10 PASS** (zero `401`, zero console errors, `4.3` task switch to `78/100`, `"Команда найма"` in `6.1`, all 8 tasks in `5.1`, `95%/5%` in `6.2`, `Завершить` unclipped in `2.3`, toast at bottom-center).
- Independent `diff-reviewer` pass caught 4 real blockers (fixed and re-verified).

## Follow-up Round 2 (`?v=105`) — Completed & Verified
1. **DB-saved rubric profiles in Invite Wizard `4.2` & Task Editor `1:5360`**:
   - `frontend/enhancements.js` (`mountTaskRubricCard`) accepts `opts.teamProfiles`, displays saved team profiles under `<optgroup label="Сохранённые профили команды">` (`value="db:<id>"`), and applies their exact `metrics`, `codeWeight`, and `passThreshold`.
   - `frontend/js/native-dashboard.js` (`renderInviteWizard`) loads `auth.getRubricProfiles()` and passes them to Step 2 (`drawInviteRubric`) with detached-DOM guard.
2. **Real DB-backed persistence for Task Editor `1:5360` & Task Bank `5.1`**:
   - Added `team_tasks` table (`backend/db.py`, SQLite + Turso compatible) and `/api/team-tasks` `GET/POST/PATCH/DELETE` CRUD (`backend/hiring.py`, `backend/server.py`, `frontend/js/api-auth.js`).
   - Wired `renderTaskEditor` (`1:5360`) and `renderTaskBank` (`5.1`) to load real task data / DB overrides, bind all `<select>` inputs (`track`, `diff`, `time`, `runs`, `rubricProfileId`), edit reference file/code and steps/tests, and persist `draft`/`published` to DB with team-scoped in-memory cache cleared on `logout()`.
3. **Pruned dead Figma screen trees from `frontend/screens.js`**:
   - Stripped `root` trees from all 87 natively rendered non-modal screens while keeping all 35 overlay modals and preserving `skillProps` on the 6 static demo report screens (`3355.9 KB -> 385.3 KB`, `-88.5%` / `-2.97 MB`).
4. **Custom accessible dropdown replacing native `<select class="ns-select">`**:
   - Added `frontend/js/custom-select.js` + `.ns-csel-*` styling in `frontend/css/native.css` (single crisp 1.5px stroke chevron, zero Chromium double-arrow bug, viewport-flipping floating listbox with `<optgroup>`, keyboard navigation, MutationObserver auto-sync, dark-mode support, automatic cleanup on SPA navigation).
5. **Verification**: `16/16` DB/auth/security tests PASS, `TEAM_TASKS_AND_RUBRIC_CHECKS_PASS`, `node --check` on all 9 JS files (including pruned `screens.js` & `custom-select.js`) PASS, CSS brace check (`1036/1036`, `428/428`) PASS, and `diff-reviewer` Round 2 cross-account cache blocker resolved & verified.
