# Session 046 — Dual-Provider Switching (NeuroAdapter + LM Studio Tunnel) & Real Connection Probes
_Date: 2026-12-20_

## Session Intent
Allow switching between server-configured NeuroAdapter and LM Studio/tunnel (`LMSTUDIO_API_URL`) in the AI settings modal even when `LLM_LOCKED=true`, and make «Проверить подключение» perform real backend probes instead of returning a fake locked `ok: true`.

## Changes Made
- **`backend/server.py`**:
  - Added `LMSTUDIO_API_URL`, `LMSTUDIO_MODEL`, and `LMSTUDIO_API_KEY` env var support alongside `LLM_API_URL`/`LLM_API_TOKEN`/`LLM_MODEL`.
  - Added `build_provider_config(provider)` and thread-safe `_RUNTIME_PROVIDER_OVERRIDE` so `POST /api/ai/config` in locked mode allows safe switching among `neuroadapter`, `lmstudio`, and `stub` (rejecting `lmstudio` with HTTP `400` if `LMSTUDIO_API_URL` is unset, never accepting client URLs/tokens).
  - Updated `sanitize_public_config()` to expose non-secret `providers` metadata (`configured`, `model`) while keeping `baseUrl: ""` and `apiKey` hidden when locked (ADR 005).
  - Fixed `POST /api/ai/test-connection` in locked mode to run real `probe_neuroadapter()` / `probe_lm_studio()` against server-side URLs (stripping raw `url` from responses when locked).
  - Updated `probe_lm_studio()` timeout to `5.0s` with `ngrok-skip-browser-warning: true` header.
- **`backend/llm_client.py`**: Added `User-Agent` and `ngrok-skip-browser-warning: true` headers for `lmstudio` requests.
- **`frontend/ai-client.js` & `frontend/enhancements.js`**: Enabled provider radio selection, real connection testing, and saving in `openLMStudioModal()` even when `locked: true` (keeping raw URL/model inputs read-only).
- **`render.yaml` & `frontend/index.html`**: Documented `LMSTUDIO_API_URL`/`LMSTUDIO_MODEL` in Render blueprint; bumped `ai-client.js` and `enhancements.js` to `?v=83`.

## Evidence
- `node --check frontend\ai-client.js`, `node --check frontend\enhancements.js`, `python -m py_compile backend\server.py backend\llm_client.py`: exit `0`.
- `verify_dual_provider.py` (live `AppHandler` in `LLM_LOCKED=true` mode): verified zero-leak `GET /api/ai/config`, real `POST /api/ai/test-connection` to local LM Studio (`8` models), runtime switch `neuroadapter` ↔ `lmstudio`, live `/api/ai/heartbeat?force=1`, and HTTP `400` / `ok: false` when `LMSTUDIO_API_URL` is unset.
- Committed & pushed to `origin/main`: `83d5965..aea3021 main -> main` (`6` files, `+299/-84`).
