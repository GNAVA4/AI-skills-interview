# ADR 005: Free Cloud Deployment on Render.com with Email OTP Auth & NeuroAdapter Proxy
_Date: 2026-12-11 session 009 | Status: active_

## Context
The user wants to publish the platform online for invited users only (free tier), backed by the university department's NeuroAdapter LLM API (`qwen3.6-35b-a3b-code`, `/api/generate`, `type: "llamacpp"`), while guaranteeing that neither the API URL nor Bearer token can ever leak to the browser, Git, or unauthorized users.

## Options considered
| Option | Pros | Cons |
|--------|------|------|
| GitHub Pages / Static Firebase | Zero server ops | Cannot hide API token/URL (browser calls API directly); free GitHub Pages has no private auth |
| Cloudflare Tunnel to local PC | Uses local GPU | PC must stay on 24/7; exposes local `subprocess` test runner on personal machine |
| Render.com Free Web Service + server-side `neuroadapter` proxy + Email OTP whitelist (`backend/auth.py`) | 24/7 free (750 h/mo), private GitHub repo, zero secrets in browser/Git, pure Python stdlib | 15-min cold start (~30–50s); stateless container |

## Decision
Deploy `python server.py` on Render.com Free (`render.yaml`) with:
1. Env-only LLM config (`LLM_PROVIDER=neuroadapter`, `LLM_MODEL=qwen3.6-35b-a3b-code`, `LLM_API_URL`, `LLM_API_TOKEN`, `LLM_LOCKED=true`) via shared `backend/llm_client.py`.
2. Zero-leak config sanitization (`sanitize_public_config()` strips `apiKey` always and `baseUrl` when locked; `POST /api/ai/config` returns `403` when locked; unauthenticated `/api/health` returns `{"ok": true}` only).
3. Email OTP + Whitelist auth (`backend/auth.py`, `AUTH_ENABLED=true`, `ALLOWED_EMAILS`, 6-digit HMAC-hashed OTP via SMTP/Resend, `HttpOnly; SameSite=Lax; Secure` signed session cookie, per-user AI rate limit).
4. Judge `max_tokens=6144` for `neuroadapter` (measured `4 131` completion tokens on `qwen3.6-35b-a3b-code` due to `reasoning_content` + JSON), keeping `3200` for local `lmstudio` (ADR 003).
— Source: `[user]` + `[inferred]`

## Consequences
- ✅ Zero secrets in Git, browser, or API responses; works with any personal email (Gmail/Yandex/Mail.ru/Resend) without a custom domain.
- ✅ Local dev (`python server.py` without env vars) stays 100% unchanged (no login screen, LM Studio default).
- ⚠️ Render Free spins down after 15 min idle (cold start ~30–50s); OTP store is in-memory (codes reset on container restart).

## Confidence
HIGH — verified via live HTTP end-to-end test covering unauth gate, Email OTP, zero-leak assertions, config lock, real unittest runner, and live `qwen3.6-35b-a3b-code` chat + hybrid grader.

## Revisit when
Scaling beyond ~50 invited users or needing multi-instance horizontal scaling (move OTP store to Redis/KV).
