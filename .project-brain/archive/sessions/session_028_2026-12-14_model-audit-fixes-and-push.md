# Session 028 — 2026-12-14 — Model/LLM Audit Fixes & Push to `origin/R&D`
← [previous session](./session_027_2026-12-14_ux-fixes-heartbeat-empty-reply.md)

## Session Intent
Audit and fix remaining model/LLM integration bugs and prompt inconsistencies across `backend/grader.py`, `backend/assistant.py`, `backend/server.py`, and `frontend/enhancements.js`, verify deterministically + on live NeuroAdapter, and commit & push to `origin/R&D`.

## What Actually Happened
Found and fixed 6 concrete model/prompt inconsistencies, verified all with deterministic tests + live NeuroAdapter, audited the staged diff for zero secrets, and pushed commit `843e73a` (`97fe32d..843e73a`) to `origin/R&D`.

## Decisions Made (with provenance)
| Decision | Options | Chosen because | Source |
|---|---|---|---|
| Non-Python fenced block handling | First block vs `python`/`py` + `preferred_fn` | Prevents SQL/text snippets from overwriting Python solution | `[inferred]` |
| `customMetrics` judge rules | `else` fallback vs explicit `elif backend_incident` | Stops `django_prod_500` rules from bleeding into `orders_dedupe` | `[inferred]` |

## What Works Now (with evidence)
- **Syntax**: `py_compile` + `node --check` → `ALL_SYNTAX_OK`.
- **Deterministic Audit Suite**: `ALL_SESSION28_DETERMINISTIC_OK` — `extract_json_object` handles prose `{foo}` & unclosed `<think>`, `call_lmstudio_judge` handles `"content": null`, `grade_attempt_with_llm` handles `"4/5"`/`None`/omitted keys without rule bleed, `extract_python_block` skips `sql` and picks `preferred_fn`, `build_system_prompt` Rule 3 uses dynamic task files, `_is_pure_question_turn` handles question openers without `?`.
- **Live NeuroAdapter**: `LIVE_SESSION28_OK` — `hb_ok=True`, `orders_dedupe` opener `"расскажи в чем проблема"` returned 732-char reply with no `postgres_prod.log` mention and no `[:16]` spoiler.
- **Git Push**: `843e73a` pushed to `origin/R&D` (`0 ahead / 0 behind`, zero secrets in staged diff).

## Files Changed
- `backend/grader.py` — `strip_thinking()`, `extract_json_object()`, `_safe_score()`, null-safe `content`, explicit `elif metric_profile == "backend_incident"`, `"checks"` in 8-metric schema, per-metric fallback backfill.
- `backend/assistant.py` — `extract_python_block(preferred_fn=...)`, dynamic `rule3_files` in `build_system_prompt()`, `_is_pure_question_turn()` without `?`.
- `backend/server.py` — `/api/health` uses `get_llm_heartbeat(cfg)`, `_handle_ai_chat_sse` logs exception class & uses `provider_display_name(cfg)` in fallback source.
- `frontend/enhancements.js` — `ml_leakage_cv` `metaLine` and `filesSummary` updated from `9 скрытых` to `10 скрытых`.

## Bugs & Insights
- Bugs → [grader-null-content-and-custom-metrics-rule-bleed](../bugs/bug_2026-12-14_grader-null-content-and-custom-metrics-rule-bleed.md)

## End State & Session Intent Check
Achieved. Branch `"R&D"` synced with `origin/R&D` at `843e73a`.
