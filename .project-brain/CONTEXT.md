# CONTEXT — AI-skills-interview (R&D)
_Last updated: 2027-01-01 (Session 070)_

## Current State
- **Branch**: `main` at commit `67f3e25` (pushed to `origin/main`; Render auto-deploys; frontend assets at `?v=103`).
- **8 runnable tasks** in `tasks/registry.py` (3 Бэкенд + 5 Данные и ML) and **4 metric profiles** (`core_6`, `ml_data`, `backend_incident`, `ab_analytics`).
- **Session 070 (`?v=103`, `67f3e25`)**: Fixed all 8 user QA feedback items:
  1. Dataset example requests (`"Напиши пример датасета..."`) stay inline in chat without triggering decision gating (`_is_data_example_request`, `_looks_like_solution_code` in `backend/assistant.py`).
  2. Off-topic guardrail (Rule 10) added to `backend/assistant.py`.
  3. End-to-end zero-token billing on AI failures/empty replies/timeouts/dropped SSE/aborts (`failed: true, billable: false, usage: {0,0,0}`) across `assistant.py`, `server.py`, `attempts.py`, `grader.py`, `ai-client.js`, `enhancements.js`.
  4. Fixed stuck-hint banner dismiss (`ReferenceError: renderComposer` → `renderClaudeStyleComposer`) and replaced gendered phrasing (`«Разберусь сам»` → `«Без подсказки»`, `«Не начал»` → `«Не начато»`).
  5. Widened default right code pane (`clamp(440px, 36vw, 580px)`) and added IDE topbar LeetCode-style layout switcher `[ Чат | Код ]` (`state.wsLayoutMode = "chat-main" | "code-main"`, defaults to `"chat-main"`).
  6. Eliminated post-line-130 code editor selection drift by migrating `.cv-editor-stage` to a single scroll container (`.cv-editor-scroll` + sticky gutter + full-height `<textarea overflow:hidden>`).
  7. Fixed grader autonomy & test-run fairness: Socratic open-ended gating without A/B/C option lists no longer downgrades independent Turn 2 candidate solutions to `guided_choice`; asking AI to run tests is neutral in `substantive_prompt_ratio` & LLM judge prompt, and UI now shows `"Без терминала · тесты кнопкой"` in `manual`/`approve` modes.
  8. Fixed chronological sorting in «Путь решения» (`ts` + parsed `HH:MM` sorting in `renderLiveSolutionPath` and `buildRealPathConfig`).
- **Session 069 (`?v=102`, `0f4b42e`)**: Added `ab_campaign_design` & `ab_splitter_debug` + `ab_analytics` profile (`Дизайн эксперимента и статистика`).
- **Session 068 (`?v=101`, `080b351`)**: 6 QA fixes (IDE history removed, strict email validation, failed-only login rate-limit, distinct `4.1` status pills, Save/`Ctrl+S`, `# БАГ` spoilers stripped).
- **Session 067 (`?v=100`, `a7e30f0`)**: Switched entire project to Qwen 4 (`qwen4-35b-a3b-m-3`).

## Active Rules & ADRs
- `ADR 001`, `ADR 002`, `ADR 004`, `ADR 005`, `ADR 006`, `ADR 007` active.
