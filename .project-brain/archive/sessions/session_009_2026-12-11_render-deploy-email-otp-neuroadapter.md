# Session 009 — 2026-12-11 — Render.com Free Deploy, Email OTP Auth, & NeuroAdapter (`qwen3.6-35b-a3b-code`)
← [session_008](./session_008_2026-12-07_commit-push-rd.md)

## Session Intent
Prepare the platform for free invite-only cloud deployment on Render.com backed by the university department's NeuroAdapter API (`qwen3.6-35b-a3b-code`), with Email OTP whitelist auth (Variant B) and strict zero-leak protection for API URL & Bearer token.

## What actually happened
1. **Probed Department NeuroAdapter API (`POST /api/models` & `POST /api/generate`)**:
   - Discovered exact Qwen 3.6 coding model ID: `qwen3.6-35b-a3b-code` (`164 096` ctx, `173.7 tok/s`), OpenAI-compatible response JSON + SSE streaming (`data: [DONE]`), requiring extra `"type": "llamacpp"` field in request body.
2. **Added Shared LLM Client (`backend/llm_client.py`) & Updated `assistant.py` / `grader.py`**:
   - Added `build_llm_request()`, `is_live_llm_provider()`, `provider_display_name()` supporting both `lmstudio` and `neuroadapter`.
   - Caught live judge truncation on `qwen3.6-35b-a3b-code` at `max_tokens=3200` (`reasoning_content` + JSON took `4 131` completion tokens); set `judge_max_tokens = 6144` for `neuroadapter` while keeping `3200` for local `lmstudio` (ADR 003).
   - Stripped raw exception details from grader error messages returned to clients so upstream URLs cannot leak.
3. **Implemented Email OTP + Whitelist Auth (`backend/auth.py`)**:
   - Pure Python stdlib (`hmac`, `hashlib`, `secrets`, `smtplib`, `urllib.request`): 6-digit HMAC-hashed OTP (TTL 10 min, max 5 attempts, 45s resend cooldown, IP rate limit), generic response to prevent email enumeration, `HttpOnly; SameSite=Lax; Secure` signed cookie session (7 days), live re-check against `ALLOWED_EMAILS`, per-user AI rate limiter (`20 req/min`), and matte-graphite `/auth/login` page.
   - Supports both SMTP (Gmail/Yandex/Mail.ru App Password) and Resend HTTPS API.
4. **Hardened `backend/server.py` & Added Render Config**:
   - Env-driven LLM config (`LLM_PROVIDER`, `LLM_API_URL`, `LLM_API_TOKEN`, `LLM_MODEL`, `LLM_NEURO_TYPE`, `LLM_LOCKED`), auto-binding `0.0.0.0:$PORT` on cloud and `127.0.0.1:8765` locally.
   - `sanitize_public_config()` strips `apiKey` always and `baseUrl` when locked; `POST /api/ai/config` returns `403` when locked; unauthenticated `/api/health` returns `{"ok": true}` only.
   - Fixed `_handle_ai_chat_sse` header `Connection: keep-alive` → `Connection: close` so HTTP/1.1 clients and reverse proxies terminate SSE cleanly on `done`.
   - Added `render.yaml` (all secrets `sync: false`) and `docs/DEPLOY_RENDER.md`.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Render.com Free + Email OTP whitelist (Variant B) | GitHub Pages / Cloudflare Tunnel / Render + Google OAuth / Render + Email OTP | Free 24/7 private repo hosting, hides API token server-side, works with any email without a custom domain | `[user]` |
| Default cloud model `qwen3.6-35b-a3b-code` | `qwen3.8-27b-vm` vs `qwen3.6-35b-a3b-code` | Faster (`173.7 tok/s`), lighter MoE, matches calibrated Qwen 3.6 family | `[user]` + `[external]` |
| Judge `max_tokens=6144` on `neuroadapter` | `3200` vs `6144` | Measured `4 131` completion tokens (`reasoning_content` + JSON) on `qwen3.6-35b-a3b-code`; `3200` returned empty `content` | `[external]` |

## What we tried that didn't work
- `max_tokens=3200` on `neuroadapter` (`qwen3.6-35b-a3b-code`) → returned `content=""` (length 0) and triggered Deterministic Fallback because `reasoning_content` consumed all 3200 tokens — DO NOT lower below `6144` for `neuroadapter`.
- `Connection: keep-alive` on SSE without `Content-Length` caused `http.client` HTTP/1.1 reader to hang until timeout — fixed with `Connection: close`.

## What works now (with evidence)
- Full live HTTP E2E test (`task-122`, exit code 0): `FULL HTTP E2E PASS! chat_source= NeuroAdapter (qwen3.6-35b-a3b-code) | grader= Hybrid LLM Judge · qwen3.6-35b-a3b-code | score= 31` — verified `py_compile`, `302 /auth/login` unauth gate, `401` API gate, minimal `/api/health`, Email OTP flow, `HttpOnly` cookie, zero token/URL leak across `/api/ai/config`, `/api/health`, `/api/ai/chat`, `/api/ai/evaluate`, `403` on locked `POST /api/ai/config`, `6/12` starter tests, live gating (`code=None` on `"сделай всё сам"`), live 6-axis Hybrid Judge, and logout.
- Local dev mode check (no env vars): `LOCAL DEV MODE OK (no auth prompt, lmstudio default, apiKey stripped)`.

## Files changed
- `backend/llm_client.py` — new shared LM Studio + NeuroAdapter HTTP builder
- `backend/auth.py` — new Email OTP + whitelist auth, session cookies, rate limiter, `/auth/login` HTML
- `backend/server.py` — env-based config, zero-leak sanitization, config lock, auth gate, `/auth/*` routes, `Connection: close` on SSE, `0.0.0.0:$PORT`
- `backend/assistant.py` — wired to `backend/llm_client.py`
- `backend/grader.py` — wired to `backend/llm_client.py`, `judge_max_tokens=6144` for `neuroadapter`, sanitized exception text
- `render.yaml` — Render Free blueprint (`sync: false` for all secrets)
- `docs/DEPLOY_RENDER.md` — deployment & SMTP/Resend setup guide
- `.project-brain/*` — updated `architecture.md`, `adr_005`, `CONTEXT.md`, `OPEN.md`, `STATE.json`, `INDEX.md`

## Magic values introduced
- `judge_max_tokens = 6144` (for `neuroadapter`) — justification: measured `4 131` completion tokens on `qwen3.6-35b-a3b-code` + ~2k safety margin.
- `OTP_TTL_SECONDS = 600` (10 min), `SESSION_TTL_SECONDS = 604800` (7 days), `OTP_MAX_ATTEMPTS = 5`, `OTP_COOLDOWN_SECONDS = 45`, `AI_RATE_LIMIT_PER_MIN = 20` — all overridable via env vars, standard security defaults for invite-only OTP login.

## Bugs found → none | Insights → none | ADRs → [adr_005](../decisions/adr_005_render-deploy-email-otp-neuroadapter.md)

## End state
All cloud-deploy, Email OTP auth, NeuroAdapter (`qwen3.6-35b-a3b-code`), and zero-leak security changes are implemented and verified end-to-end on `"R&D"` (uncommitted locally; zero secrets in repo). Ready to commit, push, and deploy on Render.com.

## Session Intent check
Achieved 100%.
