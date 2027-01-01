# Session 051 — 2026-12-20 — Remove hard token-constant cap on «Эффективность»
← [session_050](./session_050_2026-12-20_full-grader-audit-and-qa-paraphrase-tracking.md)

## Session Intent
Remove the hard `total_tokens > TOKEN_BRACKETS[3]` cap from «Эффективность» so thorough engineers who deeply explore edge cases with AI are not penalized by a fixed token constant.

## Decisions made (with provenance)
| Decision | Options | Chosen because | Source |
|----------|---------|----------------|--------|
| Never hard-cap «Эффективность» by a fixed token constant when prompts are substantive | Cap at `> 20 500` vs cap only on AST defects / low-substance waste | Deep engineering analysis of edge cases legitimately uses more tokens | `[user]` |

## What works now (with evidence)
- `python benchmarks/eval_calibration_v2.py` — `OVERALL: ALL PASS` (14/14).

## Files changed
- `backend/grader.py` — removed `elif tel["total_tokens"] > TOKEN_BRACKETS[3]` cap from «Эффективность» (kept critical AST defect cap and low-substance `sub_prompts == 0` / `sub_ratio < 0.35` caps).
