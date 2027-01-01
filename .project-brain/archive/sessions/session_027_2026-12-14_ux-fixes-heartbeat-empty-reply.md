# Session 027 — 2026-12-14 — UX Fixes, Session Reset/Isolation, Empty-Reply Fix & LLM Heartbeat
← [previous session](./session_026_2026-12-13_incomplete_verdicts_default_neuroadapter_django_task.md)

## Session Intent
Resolve all 9 user feedback items (workspace restart button, report retry reset, removing self-started Interview mode & isolating invited interviews, fixing workspace header title overlap, fixing empty AI responses after control-block stripping, moving Finish button down & removing workspace theme toggle, adding zero-GPU cached LLM heartbeat with offline chat banner, and hiding the ambiguous catalog percentage column), verify with deterministic tests + live NeuroAdapter + browser E2E, and update `.project-brain/` memory.

## What Actually Happened
All 9 items were implemented and verified end-to-end. During mobile browser E2E (`390×844`), an additional topbar overlap between `[data-nm="Таймер"]` and `.ws-topbar-title` on `#screen=1:4039` was caught and fixed immediately (`overlaps=false`, 10px gap). Also noted pre-existing mobile element overflow on guest screens `1:1246` and `1:1371` (topbar `Действия`/`Войти` and search/invite inputs) for `OPEN.md`.

## Decisions Made (with provenance)
| Decision | Options | Chosen because | Source |
|---|---|---|---|
| NeuroAdapter heartbeat endpoint | `POST /api/generate` (`max_tokens=8`) vs `POST /api/models` (`{"type":"llamacpp"}`) | `POST /api/models` checks server & model availability in ~1.1s with zero GPU inference / zero token generation | `[inferred]` |
| Heartbeat cache TTL & polling interval | 5s vs 10–20s | `15.0s` (`HEARTBEAT_CACHE_TTL_S`) + `15000ms` frontend poll (paused when `document.hidden`), balancing fast outage detection with minimal department server load | `[user]` + `[inferred]` |
| Interview mode entry | Keep on `1:1872`/`1:1371` vs Invitations-only (`1:2313` → `1:3442` → `1:4039`) | User requested removing standalone Interview mode and keeping it only for teamlead invitations | `[user]` |

## What Works Now (with evidence)
- **Syntax**: `python -m py_compile backend/assistant.py backend/server.py backend/llm_client.py` + `node --check frontend/ai-client.js frontend/enhancements.js` → `ALL_SYNTAX_OK` (exit 0).
- **Deterministic Backend Tests**: `ALL_DETERMINISTIC_TESTS_OK` — gate-only output triggers retry (`case1_calls=2`), double gate-only output synthesizes neutral decision-gate prompt (`case2_gated=True`), Turn-1 opener does not leak spoilers, `get_llm_heartbeat` caches within 15s (`hb1_ok=True`, `hb2_cached=True`, `hb_bad_ok=False`), zero secrets leaked.
- **Live Server + NeuroAdapter**:
  - `GET http://127.0.0.1:8765/api/ai/heartbeat` → `200 OK` (`ok: true`, `model: qwen3.6-35b-a3b-code`, `ttlSeconds: 15`).
  - Live turn on `django_prod_500` (`"Давай перепеши на параметризованные запросы вместо f-строк"`) → `NeuroAdapter (qwen3.6-35b-a3b-code)`, `text_len=825`, `pending_count=2`.
- **Browser E2E (`http://127.0.0.1:8765/index.html?v=29`, `73fc112a-0e08-414c-a966-82ff4866c3f1`, 0 console errors)**:
  - `1:1246` & `1:1671`: `"Успешных попыток"` header and `%` cells hidden; all 4 tasks aligned cleanly.
  - `1:1872` & `1:1371`: `"Режим собеседования"` card and `"Начать собеседование"` removed.
  - `1:3955` (desktop `1440×900` & mobile `390×844`): title/badge 10px gap (0 overlap), theme toggle removed from topbar, `"Завершить"` moved to `.ws-runs-footer` next to `"Запустить тесты"`, `"↺ Начать задание заново"` in topbar resets dialog & code on confirmation, `#ws-llm-offline-banner` shows above chat when LLM/request fails and hides when `/api/ai/heartbeat` returns `200 OK`.
  - `1:2542` → `"Решить заново"` → `1:3955` opens with empty dialog (`hasPrevMsg=false`, `~0 ток.`, `Журнал · 0`).
  - `1:2313` → `1:3442` → `1:4039` opens isolated interview with empty dialog (`hasLeak=false`), timer `3:00:00`, and on mobile `390×844` timer (`x=296..376`) and title (`x=48..286`) have `10px` gap (`overlaps=false`).

## Files Changed
- `backend/assistant.py` — `_extract_reply_parts()`, `_build_pending_decisions_prompt()`, retry on empty visible output, removed unused `payload`/`req`.
- `backend/server.py` — `probe_neuroadapter_models()`, `get_llm_heartbeat()` (15s thread-safe cache), `GET /api/ai/heartbeat`, updated `probe_neuroadapter()`.
- `frontend/ai-client.js` — `checkLlmHeartbeat(force)`.
- `frontend/enhancements.js` — `resetWorkspaceSession()`, `syncWorkspaceSessionMode()`, `confirmRestartTaskModal()`, workspace restart button, moved Finish/Submit to `runsFooter`, removed workspace theme toggle, heartbeat polling + offline banner, removed self-started Interview mode cards, `bindReportRetryButton()`, `enhanceInterviewRulesScreen()`, hid catalog `%` column.
- `frontend/styles.css` — `.ws-topbar-title` flex layout, `.ws-topbar [data-nm="Таймер"]`, `.ws-restart-task-btn`, `.ws-runs-footer`, `.ws-footer-actions`, `.ws-footer-btn`, `.ws-llm-offline-banner`, mobile rules.
- `frontend/index.html` — cache-busted assets to `?v=29`.

## Magic Values Introduced
- `HEARTBEAT_CACHE_TTL_S = 15.0` (`backend/server.py`) & `15000` ms poll (`frontend/enhancements.js`) — justification: user requested 10–20s interval to avoid overloading the department server; 15s cached check keeps GPU load at 0 and limits `/api/models` calls to at most 1 per 15s across all open tabs.
- `timerSeconds = 3 * 3600` (`frontend/enhancements.js`) — justification: matches the 3-hour interview specification on `1:3442` / `1:4039`.

## Bugs & Insights
- Bugs → [report-retry-keeps-dialog](../bugs/bug_2026-12-14_report-retry-keeps-dialog.md), [empty-reply-after-control-block-strip](../bugs/bug_2026-12-14_empty-reply-after-control-block-strip.md), [workspace-topbar-title-overlap](../bugs/bug_2026-12-14_workspace-topbar-title-overlap.md)
- Insights → [neuroadapter-models-endpoint-zero-gpu-heartbeat](../insights/insight_2026-12-14_neuroadapter-models-endpoint-zero-gpu-heartbeat.md)

## End State & Session Intent Check
Achieved all 9 items with verified evidence on `?v=29`. Local `server.py` running on `http://127.0.0.1:8765/index.html?v=29`.
