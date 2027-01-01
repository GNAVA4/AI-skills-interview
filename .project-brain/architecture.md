# Architecture — AI-skills-interview (R&D)
_Last updated: 2026-12-27 (session 067)_

## What this system does
Local web platform for evaluating developer skills in working with AI assistants on real runnable coding tasks. It pairs a decision-gated AI executor (`assistant.py`) with a 3-layer 6-metric hybrid grader (`grader.py`) backed by local Qwen 3.6 in LM Studio.

## System diagram
```mermaid
graph TD
    UI[Browser UI: frontend/] -->|HTTPS + HttpOnly Cookie| AUTH[backend/auth.py: Email OTP + Rate Limit]
    AUTH --> SRV[backend/server.py]
    SRV -->|/api/task/starter| TASK[tasks/orders_dedupe/]
    SRV -->|/api/workspace/run-tests| RUN[runner.py: 12 unittest subprocess]
    SRV -->|/api/ai/chat| ASST[backend/assistant.py: Gate + Stream Filter]
    SRV -->|/api/ai/evaluate| GRD[backend/grader.py: Telemetry + Judge + Guardrails]
    ASST --> LLM[backend/llm_client.py]
    GRD --> LLM
    LLM -->|Local Dev: OpenAI API| LMS[LM Studio: qwen4-35b-a3b]
    LLM -->|Cloud Deploy: /api/generate| NEURO[Department NeuroAdapter: qwen4-35b-a3b-m-3]
    TASK --> RUN
```

## Components

### Email OTP Auth & Rate Limiting (`backend/auth.py`)
- **What:** Invite-only email whitelist authentication (6-digit OTP via SMTP or Resend API) + signed `HttpOnly` cookie sessions + per-user AI rate limiting.
- **Why it exists:** Protects cloud-deployed instance and department LLM quota so only whitelisted users can access `/` and `/api/*`.
- **Location:** `backend/auth.py`
- **Depends on:** Python stdlib (`hmac`, `hashlib`, `secrets`, `smtplib`, `urllib.request`)
- **Used by:** `backend/server.py`
- **Non-obvious:** ⚠️ Auto-activates only when `AUTH_ENABLED=true` or `ALLOWED_EMAILS` is set; stays off in local dev. Re-checks `ALLOWED_EMAILS` on every request so removing an email revokes access immediately.

### Shared LLM Client (`backend/llm_client.py`)
- **What:** Builds HTTP requests for both local LM Studio (`/chat/completions`) and department NeuroAdapter (`/api/generate` with `"type": "llamacpp"`).
- **Why it exists:** Keeps provider differences in one place without duplicating request/header logic across `assistant.py` and `grader.py`.
- **Location:** `backend/llm_client.py`
- **Used by:** `backend/assistant.py`, `backend/grader.py`, `backend/server.py`
- **Non-obvious:** ⚠️ On NeuroAdapter `qwen3.6-35b-a3b-code`, `grader.py` uses `max_tokens=6144` (measured `4 131` completion tokens for `reasoning_content` + JSON) while keeping `3200` for local LM Studio.

### Local HTTP/SSE Server (`server.py`)
- **What:** Serves static frontend files and REST/SSE API endpoints without CORS issues.
- **Why it exists:** Isolates browser from LM Studio CORS, executes Python tests server-side, and owns gating/grading integrity.
- **Location:** `server.py`
- **Depends on:** `assistant.py`, `grader.py`, `tasks/orders_dedupe/runner.py`, LM Studio HTTP API
- **Used by:** Browser UI (`ai-client.js`, `enhancements.js`)
- **Non-obvious:** ⚠️ `DEFAULT_AI_CONFIG` defaults to `provider: "neuroadapter"`, `model: "qwen4-35b-a3b-m-3"` (with `_DEPRECATED_NEURO_MODELS` auto-migrating removed `qwen3.6-35b-a3b-code`; real token stored only in gitignored `backend_config.json` / `LLM_API_TOKEN`). Even stub fallback in `/api/ai/chat` runs through `apply_gate()`.

### Decision-Gated AI Executor (`assistant.py`)
- **What:** Enforces «AI is executor, candidate owns decisions» policy via system prompt + deterministic post-gate.
- **Why it exists:** Prevents strong LLMs from solving compact interview tasks on `"сделай всё сам"`.
- **Location:** `assistant.py`
- **Depends on:** `tasks/orders_dedupe/task_spec.json`, LM Studio streaming API
- **Used by:** `server.py`, `eval_assistant_gating.py`
- **Non-obvious:** ⚠️ `detect_decisions()` inspects **user messages only** (never assistant text) so model hints cannot unlock the gate. `strip_control_blocks()` strips `<think>` and `<gate>` live during SSE streaming.

### Hybrid 6-Metric Grader (`grader.py`)
- **What:** Scores completed attempts (0–100) via telemetry → Qwen 3.6 LLM judge → deterministic calibration guardrails.
- **Why it exists:** Eliminates both vibe-coding inflation and 1-shot/no-test deflation.
- **Location:** `grader.py`
- **Depends on:** `tasks/orders_dedupe/runner.py`, `assistant.py`, LM Studio API
- **Used by:** `server.py`, `eval_calibration.py`
- **Non-obvious:** ⚠️ `max_tokens=3200` is mandatory for Qwen 3.6 `<think>` blocks; lowering to `2200` truncates JSON. `TOKEN_BRACKETS = (5500, 9000, 14000, 20500)` is single source of truth across prompt, heuristic, and guardrails.

### Runnable Task Packages (`tasks/`)
- **What:** 4 runnable tasks (`orders_dedupe`, `django_prod_500`, `ml_leakage_cv`, `data_cleaning`) registered in `tasks/registry.py`, each with starter code, isolated subprocess `runner.py`, `task_spec.json`, and optional read-only `extra_files` (e.g. `logs/postgres_prod.log`, `logs/django_app.log`, Django migrations/models in `django_prod_500`).
- **Why it exists:** Replaces fake JS test mocks with real Python/SQLite execution and multi-tier visible smoke + hidden evaluation tests.
- **Location:** `tasks/registry.py`, `tasks/orders_dedupe/`, `tasks/django_prod_500/`, `tasks/ml_leakage_cv/`, `tasks/data_cleaning/`
- **Non-obvious:** ⚠️ `get_task_visible_test_code()` strips `TestHiddenEvaluation` before sending tests to browser or LLM; `backend/assistant.py` hides `extra_files` log contents and unmade decision options on pure Turn-1 opener questions (`hide_spoilers_for_opener`).

### Frontend Layer (`index.html`, `styles.css`, `app.js`, `enhancements.js`, `ai-client.js`, `metrics-catalog.js`)
- **What:** Full-screen responsive workspace (Screen `2.3`) and 6-axis radar/skills breakdown (Screen `2.4`).
- **Location:** repo root
- **Non-obvious:** ⚠️ `STORAGE_KEY = "proto_product_state_rd1"`. Finish button uses `evalInFlight` + `stopImmediatePropagation()` to prevent double-click race (`status: 0`). Native browser zoom only — never add `transform: scale` or `content.style.zoom`.

## Data flow (primary path)
```mermaid
sequenceDiagram
    participant U as Candidate (Browser)
    participant S as server.py
    participant A as assistant.py
    participant L as LM Studio (Qwen 3.6)
    participant R as runner.py
    participant G as grader.py

    U->>S: POST /api/ai/chat (prompt + code)
    S->>A: run_assistant_turn()
    A->>L: Stream chat (Rule 0..7 + task_spec)
    L-->>A: <think> + <gate> + reply
    A->>A: strip_control_blocks() + apply_gate(user_msgs)
    A-->>U: SSE clean text + gated badge or code diff
    U->>S: POST /api/workspace/run-tests
    S->>R: run_real_tests(code)
    R-->>U: 12 unittest results
    U->>S: POST /api/ai/evaluate
    S->>G: grade_attempt_with_llm()
    G->>L: Judge prompt (T=0.05, max_tokens=3200)
    L-->>G: JSON scores + evidence
    G->>G: apply_calibration_guardrails()
    G-->>U: Final report -> Screen 2.4
```

## Cross-cutting patterns
- **Zero third-party Python dependencies**: pure Python 3.14 stdlib only `[inferred]`
- **Dual-layer LLM safety**: never trust prompt rules alone; pair every critical prompt policy with deterministic Python guardrails (`apply_gate()`, `apply_calibration_guardrails()`) `[inferred]`
- **Transparent scoring**: always return both `rawLlmScores` and final scores with `calibrationNotes` and per-metric `evidence` `[user]`
- **Native zoom & responsive layout**: never scale page root with CSS `transform` or `zoom` `[user]`

## Tech stack
| Layer | Tech | Version | Why (if non-default) |
|-------|------|---------|----------------------|
| Backend | Python stdlib (`http.server`, `urllib`, `subprocess`, `unittest`) | 3.14 | Zero-dependency portable local bench (no `pip` in env) |
| Frontend | Vanilla HTML/CSS/JS + inline SVG radar | ES2020+ | Direct evolution from exported Figma prototype, no build step |
| LLM Runtime | LM Studio CLI (`lms`) + OpenAI-compatible HTTP | Local | Offline privacy, RTX 5070 VRAM control |
| Model | `qwen3.6-35b-a3b` | MoE 35B-A3B | Strong reasoning + fast local inference at `--gpu 0.65` |

## External services
| Service | Purpose | Auth | Gotchas / rate limits |
|---------|---------|------|------------------------|
| LM Studio (`127.0.0.1:1234/v1`) | Local chat & judge inference | None (local) | `--estimate-only` overestimates MoE VRAM; verify with `nvidia-smi` |

## What NOT to do (learned the hard way)
- Do NOT use `content.style.zoom` or `transform: scale` on the page container → breaks native browser zoom (`session 001`, ADR 004).
- Do NOT set judge `max_tokens` below `3200` on Qwen 3.6 → `<think>` truncates JSON (`session 001`).
- Do NOT trust `lms load --estimate-only` on MoE models → blocks valid `--gpu 0.65` offload (`session 001`).
- Do NOT leave `R&D` unquoted in PowerShell 5.1 → `&` breaks command parsing (`session 001`).

## Known technical debt
- `detect_decisions()` relies on regex heuristics that need negation handling / hybrid semantic check before scaling to more tasks.
- Screen `2.4` static Figma coordinates cause slight vertical overlap when «Проверка ответа ИИ» accordion is auto-expanded.

---

## Change History
_Append only._

| Date | Session | What changed | Why |
|------|---------|--------------|-----|
| 2026-12-06 | 001 | Initial architecture baseline capturing R&D commit `4313f71` | Project memory initialization |
| 2026-12-06 | 005 | Modularized layout (`backend/`, `frontend/`, `benchmarks/`, `docs/reports/`) with root `server.py` launcher (`9aa87d3`) | Clean repository structure before MR to `main` |
| 2026-12-11 | 009 | Added `backend/llm_client.py` (NeuroAdapter), `backend/auth.py` (Email OTP whitelist), zero-leak config hardening, and `render.yaml` | Free invite-only cloud deployment on Render.com with protected department API |
| 2026-12-11 | 013 | Added `tasks/registry.py`, `tasks/ml_leakage_cv/`, `tasks/data_cleaning/`, two-tier smoke+hidden test runner, post-submission comprehension Q&A modal, and multi-task UI switcher | Support classical ML & Data Analysis tasks without test-driven gaming and prepare multi-task metric calibration |
| 2026-12-11 | 014 | Added `backend/code_analyzer.py` (AST+difflib), 8-axis `ml_data` metric profile, `Smoke-trap` & `Black-box pass` guardrails, pushed `c35e34e` to `origin/R&D` | Objective domain metrics & anti-gaming protection for ML/Data tasks |
| 2026-12-14 | 027 | Added cached zero-GPU `GET /api/ai/heartbeat` (`POST /api/models` on NeuroAdapter), empty-reply retry/fallback in `assistant.py`, and workspace/catalog UX fixes (`?v=29`) | Reliable LLM status banner without GPU load + clean session reset/isolation |
| 2026-12-19 | 039 | Overhauled hybrid grader (ADR 006: `0..5` scale, `95%/5%` + up to `−25` penalty, 2-factor ownership guardrails, multi-line SQLi AST), Socratic open-ended gating, pre-start rubric configurator on `2.2`/`1.2`, `benchmarks/eval_calibration_v2.py` (`?v=76`) | Fix empty-submit/vibe-coder/test-clicker inflation, duplicate code weight, and missing per-task metrics UI |

| 2026-12-22 | 058 | Added dual SQLite/Turso DB layer (`backend/db.py`, 15-table normalized 1:N schema), DB-backed closed auth/teams/profile (`backend/accounts.py`, `frontend/js/api-auth.js`), isolated demo-admin showcase seed, admin-only `/api/ai/config`, and scrubbed subprocess sandbox (`tasks/sandbox.py`, ADR 007, `?v=92`) | Move from `localStorage` prototype to persistent multi-account Render Free + Turso backend and fix P0 `os.environ` secret exfiltration in task runners |
| 2026-12-22 | 059 | Added Stage 2 hiring service (`backend/hiring.py`: `/api/invitations/mine`, `/api/invitations`, `/api/invitations/accept`, `/api/candidates` 1:N with task filter, `/api/rubric-profiles` CRUD) and wired screens `3.2`, `3.4`, `4.1`, `4.2`, `5.3` (`?v=93`) | Fix empty `3.2` invitations for invited users and enable live cross-account invitations, 1:N candidate-to-task tracking, and persistent team rubric profiles |

| 2026-12-22 | 060 | Added Stage 3 server-recorded attempts & interview integrity service (`backend/attempts.py`: `/api/attempts/start`, `/draft`, `/hints`, `/comprehension-start`, `/submit`, `/mine`, `/:id`, plus `/api/workspace/run-tests` & `/api/ai/chat` server hooks) and wired `2.1`, `2.3`/`3.5`, `3.6`, `2.4`, `2.6`, `4.3` with 1:N candidate task switcher (`?v=94`) | End-to-end cross-account interview & training execution with anti-tampering server integrity and real DB-backed reports |
| 2026-12-22 | 061 | Added Stage 4 team review & comparison service (`backend/review.py`: `/api/invitations/:id/decision`, `/api/attempts/:id/comments`, `/re-evaluate`, `/override`, `/api/comparison`), unified `4.3` sidebar, DB-backed `114:12554` modal, dynamic `4.5` radar/table, and `6.1` team roster + admin invite-code UI (`?v=95`) | Complete multi-account hiring review workflow, dynamic comparison over `attempt_metric_scores`, and self-service team/invite management |
| 2026-12-27 | 067 | Switched default LLM across backend, frontend (`?v=100`), `render.yaml`, benchmarks, and docs to Qwen 4 (`qwen4-35b-a3b-m-3` on NeuroAdapter, `qwen4-35b-a3b` on LM Studio) + added `_DEPRECATED_NEURO_MODELS` auto-migration alias | Department NeuroAdapter removed `qwen3.6-35b-a3b-code` (`HTTP 400`) and deployed Qwen 4 (`qwen4-35b-a3b-m-3` supports MTP + 3 concurrent users) |
