# ADR 006: Asymmetric Code/Test Weight (5% / −25 Penalty), 0..5 Scale, Human-Ownership Grader & Socratic Gating
_Date: 2026-12-19 session 039 | Status: active | Supersedes: ADR 003_

## Context
User testing surfaced 7 defects in AI evaluation and gating:
1. Code behavior/tests carried 33% (`⅓`) weight and duplicated code/test signals with skill metrics, with no pre-start per-task metrics/weights selector on task condition screens (`2.2` / `1.2`).
2. Submitting an empty attempt immediately scored ~13/100 because all metrics clamped to `1..5` instead of `0..5`.
3. `Постановка запроса` and `Диагностика инцидента` were inflated (`3–4/5`) even when only 1/6 prompts was technical or `why` explicitly stated the candidate lacked independence.
4. `Проверка ответа ИИ` gave `4/5` for simply clicking «Запустить тесты» after AI wrote all the code (and clicking «Применить» falsely incremented `diffsReviewed`).
5. Multiple-choice decision options had obvious strawmen and systematic Option-B bias.
6. `Качество кода` appeared in default profiles and could show `4/5` with 3 green AST checkmarks.
7. `Обработка ошибок` gave `5/5` for writing `"проверь ошибки"` or clicking tests without concrete checks.

## Options considered
| Option | Pros | Cons |
|--------|------|------|
| Tweak prompt wording only | Minimal code change | LLM judge drifts on `"проверь ошибки"` & 100% green AI code; still 33% code weight |
| Keep `1..5` floor & symmetric 33% tests | Backwards compatible | Empty submits score > 0; AI code inflates weak candidates |
| Asymmetric `95%/5%` + up to `−25` penalty, `0..5` scale, 2-factor ownership guardrails, Socratic open-ended gating, inline per-task rubric UI | Rewards human engineering ownership, heavily penalizes broken/unsafe code, eliminates empty-submit & test-clicker inflation, fully configurable per task | Requires maintaining regex/ownership telemetry & keeping frontend/backend defaults in sync |

## Decision
1. **Asymmetric configurable code scoring**: Default `codeWeight = 5%` (`skillWeightPct = 95%`), `codePenaltyMax = 25` pts (+ AST surcharge: `+10` syntax/API, `+8` SQL f-string/`eval`/`exec`, `+5` `except: pass`, capped at `codePenaltyMax`). Both configurable per task on `2.2` / `1.2` and in `5.3` `[user]`.
2. **Scale `0..5` with empty-attempt zero floor**: Empty attempt (0 prompts + unchanged starter code) short-circuits deterministically to `0/100` (`0/5` on every metric), ignoring `runs`, 1-keystroke `manualEdits`, and garbage Q&A. Non-empty attempts with `skillPct > 0` keep a `>= 1` floor so `0/100` uniquely means "empty" `[user] + [inferred]`.
3. **Human-ownership 2-factor grading**: Remove `"Качество кода"` from default `ml_data`/`backend_incident` profiles (kept available as custom metric, aligned strictly to `5/5` when all 3 AST checks pass + all tests pass). Require BOTH passing tests AND human ownership (`ownership_signals`, `required_proactive_count`, real `diff_ratio >= 3%` manual edits, or strong Q&A) before scoring domain/error/verification metrics above `2–3/5`. Record guardrail downgrade reasons directly in `why`/`criteria` so prose never contradicts score `[user] + [inferred]`.
4. **Socratic open-ended gating & non-trivial options**: Hide A/B/C decision options by default until the candidate explicitly asks for variants; replace strawmen with plausible engineering tradeoffs at varied option positions `[user]`.
5. **Pre-start task rubric UI**: Render an inline collapsible «Метрики и веса оценки» card on `2.2` and `1.2` showing recommended metrics, weights, `codeWeight`, and `codePenaltyMax` before clicking «Начать задачу» `[user]`.

## Consequences
- ✅ Empty submits across all 4 tasks: `0/100` (all `0/5`).
- ✅ Vibe-coders/test-clickers/«проверь ошибки» with 100% green AI code: `25–39/100` live on `qwen3.6-35b-a3b-code`.
- ✅ Broken SQLi + `except: pass`: `1/100` live (`codePenalty = −25`).
- ✅ Strong proactive senior: `100/100` live.
- ✅ 3 parallel audit subagents caught & resolved 20+ subtle edge cases (multi-line SQLi AST, `"пуст"` inside `"запусти"`, 1-keystroke `manualEdits` bypass, 45-char fluff loophole, `required_*` autonomy separation, Option-B bias, retry option leak).

## Confidence
HIGH — verified by offline suite (`14/14 PASS` + invariants A–G), live NeuroAdapter `qwen3.6-35b-a3b-code` (`8/9` non-empty live PASS + `4/4` empty PASS in `task-283`; `substantive_mid_django` retried separately), and external Chrome CDP (`12/12 PASS`, Desktop Light/Dark + Mobile `390×844`, `0` console errors).

## Revisit when
Adding new task packages beyond 4 where regex-based `ownership_signals` / `detect_decisions` may warrant a lightweight LLM semantic classifier.
