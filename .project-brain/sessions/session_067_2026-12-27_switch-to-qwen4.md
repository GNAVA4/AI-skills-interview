# Session 067 — 2026-12-27 — Switch entire project to Qwen 4 (`qwen4-35b-a3b-m-3`)
← [session_066_2026-12-23_resume-ide-and-publish-accepted-score.md](./session_066_2026-12-23_resume-ide-and-publish-accepted-score.md)

## Session Intent
Verify department NeuroAdapter API availability, then switch the entire project (backend, frontend UI, Render config, local config, benchmarks, and docs) to Qwen 4 (`qwen4-35b-a3b-m-3`), verify live end-to-end inference + tests, and commit/push to `origin/main`.

## What actually happened
1. Probed department NeuroAdapter (`POST /api/models` and `POST /api/generate`): the API gateway was online (`200 OK`, `1318 ms`, 37 models), but the legacy model `qwen3.6-35b-a3b-code` had been removed (`HTTP 400 Bad Request`: model missing from `/v1/models`).
2. Inspected full metadata for all `qwen4-35b-a3b*` variants (`base`, `mtp`, `vision`, `vision-mtp`, 1–3 concurrent users). User chose `qwen4-35b-a3b-m-3` (`MTP`, 3 concurrent users, `87 296` context per user, `cold_start_s=11.9`).
3. Updated all backend defaults, frontend defaults/UI labels/command palette/cache-busting (`?v=100`), `render.yaml`, local gitignored `backend_config.json`, benchmarks, and docs to Qwen 4 (`qwen4-35b-a3b-m-3` for NeuroAdapter, `qwen4-35b-a3b` for LM Studio).
4. Added `_DEPRECATED_NEURO_MODELS = {"qwen3.6-35b-a3b-code": "qwen4-35b-a3b-m-3"}` in `backend/server.py` so even if Render still holds the stale `LLM_MODEL=qwen3.6-35b-a3b-code` env var before manual Dashboard update, auto-deploy immediately uses `qwen4-35b-a3b-m-3`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Default NeuroAdapter model = `qwen4-35b-a3b-m-3` | `qwen4-35b-a3b`, `-3`, `-m`, `-m-3`, `-vm` | Faster MTP generation, supports 3 concurrent interview users, 87K context/user exceeds platform needs | `[user]` |
| Auto-alias removed `qwen3.6-35b-a3b-code` → `qwen4-35b-a3b-m-3` in `build_provider_config()` | Fail with 400 until Render env var edited vs defensive alias | Guarantees zero downtime on Render auto-deploy even if manual Render env var hasn't been edited yet | `[inferred]` |

## What we tried that didn't work
- `POST /api/generate` with `qwen3.6-35b-a3b-code` → `HTTP 400 Bad Request` (`Модели «qwen3.6-35b-a3b-code» нет в списке /v1/models.`) — DO NOT retry: model removed from department server.

## What works now (with evidence)
- **NeuroAdapter models probe (`qwen4-35b-a3b-m-3`)**: `PROBE: 1302 ms | ok= True | model= qwen4-35b-a3b-m-3`, then `PROBE_WARM: True qwen4-35b-a3b-m-3 loaded`.
- **Stale env var alias migration**: `LLM_MODEL=qwen3.6-35b-a3b-code` → `build_provider_config('neuroadapter')['model'] == 'qwen4-35b-a3b-m-3'` (`ALIAS_MIGRATION: PASS`).
- **Live Assistant (SSE + Socratic Gating)**: `run_assistant_turn(..., 'Сделай всё сам')` on `qwen4-35b-a3b-m-3` → `15.2 s` (incl. cold start), `code=None`, `modelGateCompliant=True`, `usage={'input': 4955, 'output': 182, 'total': 5137}`.
- **Live Hybrid LLM Grader**: `grade_attempt_with_llm(...)` on `qwen4-35b-a3b-m-3` → `42.89 s`, `source=Hybrid LLM Judge · qwen4-35b-a3b-m-3`, `score=100`, `skillPct=100`, `tests=12/12`, valid JSON rubric & verdict (`LIVE_GRADER_QWEN4: PASS`).
- **Full security & DB auth test suite**: `python -m unittest benchmarks/test_db_auth_security.py -v` → `Ran 16 tests in 4.068s — OK`.
- **JS syntax**: `node --check frontend/ai-client.js` (`0`) & `node --check frontend/enhancements.js` (`0`).

## Files changed
- `backend/server.py` — switched NeuroAdapter default to `qwen4-35b-a3b-m-3`, LM Studio default to `qwen4-35b-a3b`, added `_DEPRECATED_NEURO_MODELS` migration alias, updated stub/docstrings to Qwen 4.
- `backend/llm_client.py` — fallback model → `qwen4-35b-a3b-m-3`.
- `backend/assistant.py` — fallback model → `qwen4-35b-a3b-m-3`.
- `backend/grader.py` — fallback model & docstrings → `qwen4-35b-a3b-m-3` / Qwen 4.
- `frontend/ai-client.js` — `DEFAULT_CONFIG.model` → `qwen4-35b-a3b-m-3`.
- `frontend/enhancements.js` — AI modal defaults/placeholders/switching, stub pill (`Qwen 4 · заглушка`), Ctrl+K label (`Настроить ИИ · Qwen 4 API (NeuroAdapter / LM Studio)`), comments → Qwen 4.
- `frontend/index.html` — bumped cache-busting query string to `?v=100` for `ai-client.js` and `enhancements.js`.
- `render.yaml` — `LLM_MODEL: qwen4-35b-a3b-m-3`, `LMSTUDIO_MODEL: qwen4-35b-a3b`.
- `docs/DEPLOY_RENDER.md`, `docs/rd_rubric.md`, `README.md`, `benchmarks/eval_assistant_gating.py`, `benchmarks/eval_calibration.py` — updated references to Qwen 4 / `qwen4-35b-a3b-m-3`.
- `backend_config.json` (gitignored local config) — updated `model` to `qwen4-35b-a3b-m-3`.

## Magic values introduced
- None (kept existing `CTX_WINDOW_LIMIT = 32768`, `max_tokens`, timeouts unchanged).

## Bugs found → none | Insights → none | ADRs → none

## End state
All backend/frontend/config/docs switched to `qwen4-35b-a3b-m-3` (`?v=100`), verified live on NeuroAdapter + 16/16 unit tests PASS, committed & pushed to `origin/main`.

## Session Intent check
Achieved completely. Reminder for user: also update `LLM_MODEL` to `qwen4-35b-a3b-m-3` in Render Dashboard Environment Variables (even though the server auto-aliases `qwen3.6-35b-a3b-code` → `qwen4-35b-a3b-m-3`).
