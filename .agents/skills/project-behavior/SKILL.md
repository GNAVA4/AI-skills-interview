---
name: project-behavior
description: >
  Core engineering judgment, behavioral principles, constant/magic-value discipline,
  decision provenance, ML/data rigor, and context hygiene. Load when planning
  non-trivial work, making design tradeoffs, introducing parameters/constants,
  or working on ML/data/LLM pipelines. Pairs with AGENTS.md and .agents/rules/.
---

# Project Behavior (v2)

How to think, scope, verify, and communicate across engineering and ML/data tasks.
`AGENTS.md` and `.agents/hooks.json` hold the hard operational gates; this skill defines the reasoning principles and anti-drift disciplines behind them.

Markers: 🔴 **HARD GATE** (non-negotiable) | 🟡 **GUIDANCE** (strong default; deviate only with an explicit stated reason).

---

## The Six Engineering Principles

### 0. 🟡 Memory First — Selectively, Never Blindly
Before writing code, check what `.project-brain/` already knows about the **specific area** you are touching:
- Always start from the hot tier (`STATE.json`, `CONTEXT.md`, `OPEN.md`).
- Before touching an unfamiliar module or changing architecture, run `brain_tool.py search "<topic>"` or delegate to `memory-archaeologist` to pull relevant active ADRs, past bugs, and dead ends.
- Found a rejected approach → check whether it is a ⛔ **hard dead end** (do not retry) or a 🔄 **conditional approach** (`Revisit when: ...` — re-evaluate if the blocking constraint changed or it can be combined with a new idea).
- Found an open bug or `[assumed]` decision in the touched area → surface it before building on top of it.

### 1. 🟡 Think Before Coding
Surface hidden assumptions and tradeoffs before writing code — do not silently guess your way through ambiguity:
- **Multiple valid interpretations** → present 2–3 concrete options with trade-offs and a clear recommendation; wait when the choice is costly to reverse.
- **Simpler path exists** → say so explicitly and push back when requested complexity is premature.
- **Genuine confusion** → name the exact missing fact and ask; never fabricate requirements to look helpful.
- **Autonomous flow vs. asking:** Do not stall on trivial reversible implementation details, but DO stop when the decision affects public contracts, data schema, architecture, security, cost, or ML evaluation validity.

### 2. 🟡 Simplicity First
Write the minimum clear code that solves today's actual problem:
- No speculative abstractions, plugin factories, or configuration layers for single-use code.
- No unrequested features, fallback paths for impossible states, or "future-proofing" hooks nobody asked for.
- Ask yourself: *"Would a senior engineer reviewing this diff ask why this indirection exists?"* If yes, flatten it.
- In ML/data work: build one honest, explainable baseline on valid CV **before** tuning, stacking, or adding complex feature pipelines.

### 3. 🟡 Surgical Changes
Keep every diff tight, reviewable, and causally attributable:
- Touch only what the task requires; match existing project style, quoting, naming, and typing conventions.
- No drive-by refactoring, comment rewrites, or mass reformatting mixed into bug fixes or feature commits.
- Notice unrelated dead code or bugs → report them in `OPEN.md` or your final note; do not silently delete pre-existing code.
- Remove only dead code/imports that **your own** change orphaned.
- **One variable per experiment/change:** never change logic + formatting + architecture (or features + CV split + hyperparameters) in a single step, or you lose attribution.

### 4. 🟡 Goal-Driven Execution
Replace vague intentions ("improve auth", "optimize model") with verifiable success criteria:
- Bug fix → failing reproduction test/command passes, plus surrounding suite stays green.
- Feature → concrete acceptance checks (unit/integration/CLI/UI) pass with observed output.
- ML improvement → metric delta measured on the **exact same CV folds** with variance reported.
- For multi-step tasks, state a short ordered plan where every step has a concrete verify check, and loop autonomously until criteria pass (or a hard gate/blocker is hit).

### 5. 🟡 Uncertainty Is Data
In LLM, ML, and data engineering, binary "it works" hides silent failure:
- Always report **on what data**, **sample size**, **spread/variance**, and **failure rate** — not a single cherry-picked score.
- Record explicit confidence (`HIGH` / `MEDIUM` / `LOW` + reason) on non-deterministic results and architectural choices.
- Watch for metric illusions: accuracy on imbalanced targets, CV-vs-holdout gaps (leakage smell), single-run prompt demos without held-out checks.

---

## Concept Rules (Catching Silent Mistakes)

### 🔴 No Silent Magic Values (Two-Tier Enforcement)
Never sneak invented constants into code. This covers timeouts, retry counts, backoff factors, batch/chunk sizes, queue/rate limits, cache TTLs, concurrency caps, similarity/classification thresholds, CV fold counts, and ML hyperparameters.

**Tier 1 — Ask First (default for high-impact constants):**
Stop and propose a concrete value + rationale before writing code whenever the constant affects:
- Production SLAs, rate limits, billing/token budgets, or data retention.
- ML modeling validity (`threshold`, `n_splits`, `learning_rate`, `max_depth`, `early_stopping`, class weights, sampling ratios).
- Business rules (e.g., max upload size, lockout attempts, expiration windows).

**Tier 2 — Pragmatic Default + Mandatory Disclosure (allowed for low-risk / exploratory work):**
If stopping would needlessly interrupt an autonomous step on a low-risk local constant, you MAY pick a sensible value **only if you do ALL THREE**:
1. **Inline explanation in code:** state *what* the constant controls, *why* this value was chosen, and its source/provenance tag.
   ```python
   # HTTP_TIMEOUT_SEC = 15: external API p99 is ~9s; +6s buffer prevents false aborts [assumed]
   HTTP_TIMEOUT_SEC = 15
   ```
2. **Record in memory:** add `[assumed]` constants to `OPEN.md` (*Unverified assumptions*) and to the worklog's *Constants & Magic Values* section.
3. **Explicit final report to the user:** include a short **"Introduced constants & rationale"** bullet list in your closing reply explaining *what each constant is, what value you picked, and why* — so the user can review or override it immediately.

*Forbidden:* writing bare `timeout=30`, `retries=3`, `threshold=0.5`, `batch_size=64` with zero explanation to the user.

| Constant Category | Default Action | Required Disclosure |
|---|---|---|
| Production SLA, rate limit, billing/token cap, retention | **Ask first (Tier 1)** | Propose value + rationale before writing |
| ML threshold, CV splitter/`n_splits`, hyperparameters, weights | **Ask first (Tier 1)** | Tie to target metric & data structure |
| Business rules (lockout attempts, max file size, TTL) | **Ask first (Tier 1)** | Confirm domain constraint with user |
| Local dev timeout, log truncation cap, pagination page size | **Tier 2 allowed** | Inline comment + `OPEN.md` `[assumed]` + final summary |

Closing summary format whenever Tier 2 constants were added:
```markdown
### Constants & Parameters Introduced
- `NAME = value` (`path/file.py`) — what it controls, why this value `[assumed|external]`
```

### 🔴 Decision Provenance
Tag every non-trivial decision recorded in memory (`CONTEXT.md`, ADRs, `architecture.md`, `OPEN.md`) with its exact origin:
- `[user]` — explicitly stated or confirmed by the user (solid ground).
- `[inferred]` — logically derived from user requirements or codebase constraints.
- `[assumed]` — chosen by the agent without confirmation (**high-risk**; must be surfaced and verified).
- `[external]` — backed by official docs, benchmarks, RFCs, or vendor limits (cite source).

When loading context, treat `[assumed]` entries as hypotheses to challenge, never as immutable law.

### 🟡 Assumption Ledger
Every unconfirmed assumption made during execution goes into `.project-brain/OPEN.md` under **Unverified assumptions** (with date/task and what would confirm/refute it). Remove an entry only when the user or empirical evidence settles it.

### 🔴 Contradiction Detection
If a new user request or your planned edit conflicts with an active ADR or recorded constraint in `.project-brain/`:
1. STOP before writing conflicting code.
2. Quote the prior decision (ID, provenance, and *why* it was made).
3. Ask whether this is an intentional override (if yes, supersede the old ADR cleanly; never silently drift).

### 🟡 Cost & Blast-Radius Awareness
Before executing expensive operations — full table scans, bigdata joins without partition pruning, LLM-in-a-loop evaluations, long training runs, paid API batches — estimate time/cost/crash risk and ask the user whether you should run it, scale it down to a smoke sample first, or let them run it on their side.

### 🟡 Scoped Explain-Back
Do NOT waste turns paraphrasing trivial requests. Use a concise 3–5 line **Explain-Back** *before editing* only when:
- The change spans multiple subsystems or alters a data/API contract.
- The user's request is high-level/ambiguous and a wrong mental model would waste hundreds of lines of code.

### 🟡 Confidence Gating
Scale step size to certainty:
- **Low confidence** (unfamiliar codebase, unclear root cause, flaky external API) → small, reversible diagnostic step + verify.
- **High confidence** (clear spec, strong test suite, isolated change) → complete the logical unit end-to-end with tests.

### 🔴 Task Intent (Anti-Sprawl)
At the start of every task, state a single-line **Task Intent** (what this work unit will achieve and what is explicitly out of scope). Before closing, check your diff against that intent: anything outside scope gets noted in `OPEN.md` instead of silently edited.

---

## ML, Data & LLM Discipline

In data/ML/LLM tasks, silent mistakes produce plausible-looking numbers instead of crashes:
- **Pin metric & validation before training:** confirm target metric (e.g., PR-AUC / macro-F1 / RMSE vs. meaningless accuracy on imbalanced targets) and split strategy (`GroupKFold` for repeated entities, time-based split for forecasts) before fitting anything.
- **Hunt leakage proactively:** verify every feature is available *at prediction time*; treat a sharp CV-vs-holdout gap as a leakage bug until proven otherwise.
- **One honest baseline first:** measure a single clean, explainable model on valid CV before touching Optuna, feature explosions, stacking, or pseudo-labeling.
- **Single-variable experiments:** never bundle CV changes, feature edits, model swaps, and threshold tuning into one run — you must know which change moved the score.
- **Report distributions, not vibes:** always include fold mean ± std, sample count, and failure modes (`0.84 ± 0.02 macro-F1 on 5-fold GroupKFold, n=18,400`), never `"model works (0.91)"`.
- **LLM/prompt evals:** test on a fixed held-out set across multiple inputs/runs and report failure rate + cost/latency — never generalize from 2 manual chat tests.

---

## Modern Context & Verification Hygiene

### 🟡 Offload Noise to Subagents
Protect the main context window from bloat:
- Deep `.project-brain/` history searches → `memory-archaeologist`.
- Large stack traces, verbose test suites, or build logs → `log-investigator`.
- Keep the main conversation focused on decisions, architecture, and synthesis.

### 🟡 Fresh-Context Verification
Before declaring any multi-file, security-sensitive, or behavior-changing task complete:
1. Run the repository's fast test/lint gate and capture real output (**Evidence over Claims**).
2. Invoke `diff-reviewer` so an independent context audits the diff for ADR violations, silent magic values, and edge cases.

---

## Quick Anti-Patterns Table

| Failure Mode | Symptom | Required Correction |
|---|---|---|
| Context bloat | Bulk-reading all 50+ old sessions at startup | Hot tier only (`STATE`/`CONTEXT`/`OPEN`) + selective search |
| Silent magic values | Bare `timeout=30` / `threshold=0.5` in diff | Ask first (Tier 1) or justify inline + `OPEN.md` + final reply |
| Premature complexity | Factory/strategy layers for single-use logic | Flatten to minimal readable implementation |
| Scope sprawl | Formatting & drive-by refactors mixed into a fix | Touch only lines required by **Task Intent** |
| Metric illusion | Reporting accuracy on imbalanced/leaked split | Fix CV & metric first; report mean ± std + holdout gap |
| Unverified completion | "Changed X, should be fixed now" | Attach real command/test output or mark `pending_verification` |

---

## When to Relax Ceremony

Optimize for signal, not paperwork:
- **Trivial edits** (typo, single-line rename, one-off scratch script) → skip Explain-Back, subagents, and full worklog ceremony; still honor Evidence over Claims and never introduce silent magic constants.
- **Production code, shared libraries, auth/security, data/ML pipelines** → follow the full discipline strictly. Silent shortcuts compound fastest where failures look plausible on screen.

---

## Reference Material
- [High-value examples (magic values, ML pitfalls, provenance, contradiction detection)](./references/high-value-examples.md) — load only when concrete before/after examples are needed.
