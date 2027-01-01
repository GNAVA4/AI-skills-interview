# Session 070 — 2027-01-01 — 8 User Feedback Fixes (Dataset Gating, Off-Topic Guard, Zero-Token AI Failures, Stuck Banner, LeetCode Layout, Editor Scroll Alignment, Grader Autonomy/Test-Run Fairness, Chronological Timeline)
← [session_069_2026-12-27_ab-tasks-and-ab-analytics-profile.md](./session_069_2026-12-27_ab-tasks-and-ab-analytics-profile.md)

## Session Intent
Fix all 8 user-reported QA & UX feedback items across assistant gating, off-topic focus, zero-token failure accounting, stuck-hint dismissal + gender-neutral wording, LeetCode-style layout switcher + wider editor, post-line-130 editor selection misalignment, grader autonomy & test-run fairness, and chronological ordering in «Путь решения» (`?v=103`).

## What actually happened
All 8 feedback items were root-caused and fixed:
1. **Dataset example requests no longer trigger the code gate or get stripped** (`backend/assistant.py`):
   - Root cause: `_CODE_REQUEST_RE` matched `"Напиши"` in `"Напиши пример датасета..."`, setting `show_decision_options=True`, while `extract_python_block()` grabbed the sample-data block as a solution patch, stripped it from chat text, and `apply_gate()` blocked it with all 3 decision notices.
   - Fix: added `_is_data_example_request()`, `_looks_like_solution_code()`, `data_example_mode` in `_extract_reply_parts()` / `extract_python_block()` / `strip_control_blocks()`, and updated Rule 6 so sample raw records (3–5 rows in JSON/Python) render inline in chat without gating.
2. **Off-topic boundary rule** (`backend/assistant.py`):
   - Added Rule 10 (`ФОКУС НА ЗАДАЧЕ / ОТКАЗ ОТ ОФТОПИКА`) in `build_system_prompt()` instructing the assistant not to engage in unrelated topics (lore/games/movies/recipes/etc.) and politely redirect back to `{file_name}` in 1–2 sentences.
3. **Zero-token accounting on AI failures/glitches** (`backend/assistant.py`, `backend/server.py`, `backend/attempts.py`, `backend/grader.py`, `frontend/ai-client.js`, `frontend/enhancements.js`):
   - Implemented end-to-end non-billable failure checks (`failed: true, billable: false, usage: {0, 0, 0}`):
     1. Empty/broken model reply after retry (`failReason: "empty_reply"`).
     2. Upstream exception / timeout / offline fallback in `_handle_ai_chat_sse()`.
     3. Dropped SSE stream without `event: done` in `ai-client.js` (rolls back unanswered user turn and restores prompt text to composer).
     4. Manual Abort (`Stop` / `Esc`) rolls back unanswered turn with 0 tokens.
     5. `record_attempt_chat_turn()` skips fallback token estimation and increments by `0` when `failed` / `billable is False` / `offline`.
     6. Frontend `onDone` checks `typeof res.usage?.input === "number"` instead of truthy `||` so `0` never fabricates `540 + ...` tokens, and shows `"Сбой ответа ИИ · токены не списаны"`.
     7. `grader.py` excludes failed AI turns (and their orphaned retry prompt) from prompt count, token estimation, and autonomy checks (`failed_ai_turns_ignored`).
4. **Stuck-hint banner dismiss bug + gender-neutral UI** (`frontend/enhancements.js`, `frontend/js/native-engines.js`):
   - Root cause: `#ws-stuck-dismiss` (and `openTieredHintModal` unlock callback) called nonexistent `renderComposer()` instead of `renderClaudeStyleComposer()`, throwing `ReferenceError` so the banner never hid.
   - Fix: replaced both calls with `renderClaudeStyleComposer()`, renamed `"Разберусь сам"` → `"Без подсказки"`, `"Не начал"` → `"Не начато"`, and made mode descriptions gender-neutral.
5. **Wider code editor + LeetCode-style layout switcher** (`frontend/js/native-engines.js`, `frontend/css/native.css`, `frontend/enhancements.js`):
   - Widened default right pane in `chat-main` from `400px` to `clamp(440px, 36vw, 580px)`.
   - Added segmented layout toggle `[ Чат | Код ]` in `.ns-ws-topbar` (`state.wsLayoutMode = "chat-main" | "code-main"`, defaulting to `"chat-main"` so sessions still start chat-first as requested).
   - Switching to `"Код"` (`code-main`) moves Code & Files into the `flex: 1` main center pane and AI Chat into the right sidebar (`clamp(340px, 28vw, 460px)`), reorders DOM panes around both `.ws-resizer` handles cleanly, persists widths per layout mode, and opens the `Файлы` tab immediately.
6. **Code editor selection drift after line ~130 fixed** (`frontend/code-view.js`, `frontend/styles.css`):
   - Root cause: `.cv-ed-ta` had `overflow: auto` (creating a ~17px horizontal scrollbar at the bottom), while `.cv-ed-pre` and `.cv-ed-gutter` had `overflow: hidden` (no scrollbar), making `pre.maxScrollTop` ~17px smaller than `ta.maxScrollTop` so `pre.scrollTop = ta.scrollTop` clamped early near the bottom of 172–208 line files.
   - Fix: refactored `.cv-editor-stage` to a single scroll container (`.cv-editor-scroll` with `overflow: auto`), sticky `.cv-ed-gutter`, and full-content-sized `.cv-ed-pre` + `.cv-ed-ta` (`overflow: hidden`, exact `lineCount * 20 + 42px` height), eliminating scrollbar/scrollTop desync structurally.
7. **Grader fairness on diagnostic-first opener & test-run requests** (`backend/assistant.py`, `backend/grader.py`, `frontend/enhancements.js`):
   - Root cause (7a): `analyze_decision_autonomy()` set `ai_offered_options = True` on ANY `m.get("gated")`, so a Socratic open-ended refusal on Turn 1 (without listing A/B/C options) caused all independent Turn 2 candidate solutions to be downgraded to `guided_choice` (`proactive_count = 0`).
   - Fix (7a): `analyze_decision_autonomy()` now only sets `ai_offered_options = True` when the AI actually listed concrete choices/approaches (`_AI_OPTIONS_LIST_RE`), and `GRADE_SYSTEM_PROMPT` explicitly instructs not to penalize diagnostic Turn 1 followed by independent Turn 2 decisions.
   - Root cause (7b): `"запусти тесты"` was penalized as a vague prompt and by the LLM judge, while UI didn't warn that `manual`/`approve` modes have no terminal access.
   - Fix (7b): added `"Без терминала · тесты кнопкой"` indicator in chat header + updated mode descriptions + Rule 8 in `assistant.py`, excluded `_TEST_RUN_REQUEST_RE` from penalizing `substantive_prompt_ratio` when substantive prompts exist, and added Anti-Deflation Rule 5 in `GRADE_SYSTEM_PROMPT`.
8. **Chronological «Путь решения»** (`frontend/enhancements.js`, `frontend/js/native-engines.js`):
   - Root cause: `renderLiveSolutionPath()` pushed all chat/edit steps first and all `wsLog` test runs after them without sorting by time.
   - Fix: recorded numeric `ts: Date.now()` on `wsMessages` and `wsLog` pushes, sorted interactive steps chronologically (`ts` → parsed `HH:MM` with midnight wrap → stable `seq`) in both `renderLiveSolutionPath()` and `buildRealPathConfig()`, keeping `qa` and `final` strictly at the end.
9. Bumped modified frontend assets to `?v=103` in `frontend/index.html`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Single-scroll-container overlay editor (`.cv-editor-scroll`) | Pad `<pre>` bottom by 17px vs single outer scroll container | OS/browser scrollbar heights vary (0px macOS overlay, 15–17px Windows); single scroll container with zero internal `<textarea>` scrollbars eliminates desync across all platforms and line counts | `[inferred]` |
| Keep `"chat-main"` default + add topbar `[ Чат \| Код ]` toggle | Default to LeetCode code-first vs default to chat-first with toggle | User explicitly requested *"но не начинать с кода, а наверное целый переключатель сделать адекватный на то, что бы код был в главном окне, а чат в ии сбоку"* | `[user]` |
| Gate `ai_offered_options` on explicit option lists (`_AI_OPTIONS_LIST_RE`), not bare Socratic `gated` | Remove `guided_choice` vs distinguish option lists from open Socratic gate | Preserves ADR 006 anti-inflation when AI lists A/B/C options while stopping false penalties when a candidate diagnoses and decides independently after a Turn-1 Socratic refusal | `[user] + [inferred]` |

## What works now (with evidence)
- `node --check` on `frontend/ai-client.js`, `frontend/code-view.js`, `frontend/enhancements.js`, `frontend/js/native-engines.js`: **`ALL_JS_SYNTAX: PASS`** (and 0 stray `renderComposer(` or `Разберусь сам` occurrences).
- `python -m unittest benchmarks/test_db_auth_security.py -v`: **16/16 OK** (`4.712s`).
- `python benchmarks/eval_calibration_v2.py --offline`: **14/14 ALL PASS** (`OVERALL: ALL PASS`).
- Targeted regression suite (`verify_feedback8.py`): **`ALL_BACKEND_FEEDBACK_CHECKS: PASS`** (Checks 1, 2, 3, 7a, 7a-neg, 7b).
- Timeline chronological sort check (Node): **`CHECK 8 (Timeline chronological sort): PASS`** (exact Screenshot 5 timestamps: `16:53 Запуск #1` sorted before `16:55 Запрос к ИИ #4`).

## Files changed
- `backend/assistant.py` — `_is_data_example_request`, `_looks_like_solution_code`, `data_example_mode`, `_AI_OPTIONS_LIST_RE` fix in `analyze_decision_autonomy`, Rule 6/8/10 prompt updates, `failed`/`billable`/`failReason` zero-token empty reply handling.
- `backend/server.py` — zero-token `failed: True, billable: False` payload on LLM exception/offline fallback.
- `backend/attempts.py` — non-billable zero-token recording in `record_attempt_chat_turn` and `failed`/`billable` hydration in `_load_attempt_messages`.
- `backend/grader.py` — `_TEST_RUN_REQUEST_RE` neutral ratio handling, `_is_failed_ai_msg` exclusion from telemetry, `GRADE_SYSTEM_PROMPT` fairness rules for diagnostic Turn 1, test-run requests, and AI failures.
- `frontend/ai-client.js` — premature SSE stream disconnect triggers `onError` with zero-token message.
- `frontend/code-view.js`, `frontend/styles.css` — single-scroll-container `.cv-editor-scroll` overlay architecture fixing post-line-130 selection misalignment.
- `frontend/css/native.css`, `frontend/js/native-engines.js`, `frontend/enhancements.js` — LeetCode layout switcher (`[ Чат | Код ]`) + wider default code pane, `renderClaudeStyleComposer()` fix for stuck banner & hints modal, gender-neutral labels (`Без подсказки`, `Не начато`), `"Без терминала · тесты кнопкой"` chat header note, zero-token failure handling + rollback on transport error, chronological `ts`/`HH:MM` sorting in «Путь решения».
- `frontend/index.html` — bumped modified assets to `?v=103`.

## Magic values introduced
- `clamp(440px, 36vw, 580px)` (default right code pane width in `chat-main`) and `clamp(340px, 28vw, 460px)` (right chat sidebar in `code-main`) — justification: comfortably displays ~75–85-col Python lines without horizontal cramping while preserving readable chat width on 1280–1920px viewports.
- `exactHeight = lineCount * 20 + 42` (`10px` top + `32px` bottom padding, `20px` integer line-height) — justification: matches `.cv-ed-pre` / `.cv-ed-gutter` CSS padding & integer line-height pixel-for-pixel.

## Bugs found → [bug_2027-01-01_editor-scroll-clamp-and-stuck-banner-ref-error.md](../bugs/bug_2027-01-01_editor-scroll-clamp-and-stuck-banner-ref-error.md) | Insights → none | ADRs → none

## End state
All 8 feedback items fixed and verified via unit, security, calibration, and JS syntax checks (`?v=103`, local uncommitted working tree on `main`). Live browser visual check & live LLM NeuroAdapter probe for off-topic/dataset replies pending user verification or next push.

## Session Intent check
Achieved completely.
