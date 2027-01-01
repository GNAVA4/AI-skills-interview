# INSIGHT: Department NeuroAdapter `POST /api/models` Enables Zero-GPU Heartbeat
_Filed: 2026-12-14 session 027_
_Category: performance | architecture | tooling_

## The finding
Department NeuroAdapter rejects `GET /api/models` (`405 Method Not Allowed`) and `GET /api/health` (`404`), but accepts `POST <prefix>/api/models` with `{"type": "llamacpp"}` and `Authorization: Bearer <token>`, returning `200 OK` with all 22 `llama-swap` models and their `status.value` (`"loaded"` / `"unloaded"`) in ~1.1s with **zero GPU inference / zero token generation**.

## How we found it
Probed candidate endpoints on the configured NeuroAdapter host before implementing `/api/ai/heartbeat`.

## Evidence
- `POST /api/models {"type": "llamacpp"}` → `200 OK`, `1124 ms`, 22 models including `qwen3.6-35b-a3b-code`.
- `GET /api/ai/heartbeat` with `HEARTBEAT_CACHE_TTL_S = 15.0` returned `{'ok': True, 'provider': 'neuroadapter', 'model': 'qwen3.6-35b-a3b-code', 'modelStatus': 'unloaded', 'ttlSeconds': 15, 'cached': False}` and `cached: True` on repeat within 15s.

## Action taken
Implemented `probe_neuroadapter_models()` and `get_llm_heartbeat()` (15s thread-safe cache) in `backend/server.py`, used for both `/api/ai/heartbeat` and `/api/ai/test-connection`, polled every 15s by `frontend/enhancements.js` (skipped when `document.hidden`).

## Applies when
Health-checking NeuroAdapter (`llama-swap` proxy) without loading/running the LLM or consuming department GPU quota.

## Does NOT apply when
Checking local LM Studio (`GET /v1/models` via `probe_lm_studio()`).
