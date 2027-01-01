# Session 042 — Guided Hints Reset Button, Abort AI Reply (Stop/Esc), Clean Chat Header & Manual Tab Alignment
_Date: 2026-12-19_

## Session Intent
Implement 4 targeted UX polish improvements requested by user:
1. Enable «Начать задание заново» button in Guided Hints mode (`2.5`).
2. Add ability to abort an in-flight AI chat reply via Stop button (`■` in composer & `■ Прервать` in thinking row) or `Escape` key.
3. Right-align `Платформа: X/5 · вес Y%` hints in the «Ручная правка баллов» modal tab (`114:12554`).
4. Remove the redundant «Потрачено: ~X ток. (справочно)» pill from the chat header (tokens are already shown in the Context Window ring).

## Changes Made
- **`frontend/ai-client.js`**:
  - Added `signal` (`AbortSignal`) and `onAbort` support to `streamChat()` (both live SSE `/api/ai/chat` and offline fallback), cancelling cleanly on `AbortError` without marking backend offline.
- **`frontend/enhancements.js`**:
  - Removed `&& !guidedStep` gate on `#ws-restart-task-btn` so «Начать задание заново» appears in both `2.3` and `2.5` (Guided Hints).
  - Removed `#ws-hdr-tokens` («Потрачено: ~X ток. (справочно)») from `renderAgentHeader()`.
  - Added `activeChatAbort`, `abortActiveChat()`, composer Stop button (`#ws-send-btn.is-stop`), inline `#ws-stop-inline` («■ Прервать») in the thinking row, and `Escape` key handler to interrupt AI replies immediately.
  - Moved `Платформа: X/5 · вес Y%` out of `.es-row-name` into `.es-row-top` with `.es-orig-right` so all rows right-align cleanly regardless of metric title length.
- **`frontend/css/native.css`, `frontend/index.html`**:
  - Added `.ws-send-btn.is-stop`, `.ws-stop-inline-btn`, and `.es-orig-right` styles; bumped assets to `?v=79`.

## Evidence
- `node --check frontend\ai-client.js frontend\enhancements.js`: exit `0`.
- External Chrome CDP (`verify_ux_polish_4.mjs`): `hasRestart: true`, `noHdrTokens: true`, `hasRingTokens: true`, `stopBtnVisible: true`, `abortCheck.ok: true` (`Escape` cancels stream & clears Stop/thinking UI), `alignCheck.ok: true` (`spread: 0px`, all 5 labels at `right: 976px`), `errors: []`. Visually verified `ws_hints_stop_and_reset.png` and `modal_43_manual_aligned.png`.
