---
name: project-bugs-insights
description: >
  Captures bugs, engineering/ML insights, and Architecture Decision Records (ADRs) in
  .project-brain/ with YAML frontmatter tags, decision provenance, and supersession chains.
  Trigger immediately when a non-trivial bug is found, an unexpected behavior or empirical
  finding is discovered, or a significant architectural decision is made.
---

# Project Bugs, Insights & Decisions (ADRs)

Records what broke, what was empirically learned, and what was decided — written for fast selective retrieval via `brain_tool.py` and `memory-archaeologist`.

---

## File Types & Collision-Free Unique IDs

Never use sequential numbers (`adr_001`, `bug_001`) — parallel agent sessions will collide and overwrite each other.
Always create new files via `brain_tool.py new` (generates sortable UTC timestamp + 4-char random hex ID with exclusive create):

```bash
python .agents/skills/project-memory/scripts/brain_tool.py new bug --slug "token-expiry" --tags "auth"
python .agents/skills/project-memory/scripts/brain_tool.py new insight --slug "batch-size-oom" --tags "ml,gpu"
python .agents/skills/project-memory/scripts/brain_tool.py new adr --slug "use-postgres" --tags "db,arch"
```

- **Bug** → `.project-brain/bugs/bug_<YYYYMMDD-HHMMSS_hex4>_<slug>.md`
- **Insight** → `.project-brain/insights/insight_<YYYYMMDD-HHMMSS_hex4>_<slug>.md`
- **ADR** → `.project-brain/decisions/adr_<YYYYMMDD-HHMMSS_hex4>_<slug>.md`

Rule: file immediately on discovery — don't rely on remembering it at the end of a long session.

---

## Bug Template

```markdown
---
id: bug_20270101-094612_4b1c
date: YYYY-MM-DD
session: session_20270101-094612_a7f3
status: open # open | fixed | workaround | wont-fix
severity: high # critical | high | medium | low
tags: [module, topic]
---

# BUG: [Specific Title]

## Symptom
[Exact observable behavior; verbatim error message]

## Minimal Reproduction
1. [Exact command / input]

## Root Cause
[Verified origin — leave blank until confirmed by evidence]

## Attempts & Alternatives (Separate Hard Dead Ends from Conditional Ideas!)

Do NOT lump every unsuccessful attempt into a permanent "DO NOT retry" ban — sometimes an approach only failed due to a temporary constraint and becomes the best solution later once something else changes. Always split into two buckets:
- ⛔ **Hard dead end:** structurally impossible or violates a fundamental invariant (do not retry unless the core invariant changes).
- 🔄 **Conditional / revisit later:** did not work under the current setup, *but has potential* if another factor changes — always write **`Revisit when:`** (e.g., *"revisit if combined with caching / after upgrading library X / when moving off SQLite"*).

## Fix & Verification Evidence
- **Change:** [exact surgical fix + affected files]
- **Evidence:** [test output / run log / "user-confirmed YYYY-MM-DD" — or mark `pending_verification`]

## Prevention (Compounding Loop)
Choose the lightest durable guard that prevents the **failure symptom / invariant violation** from recurring — without forbidding future alternative implementations:
1. **Regression test** (default first choice — reproduces the exact bug and locks in the invariant).
2. **Lint / AST / type / hook check** (when an entire class of mistakes can be caught automatically).
3. **Rule or memory note** (only when automated checks aren't practical).
```

---

## Insight Template

```markdown
---
id: insight_20270101-094612_8d2e
date: YYYY-MM-DD
session: session_20270101-094612_a7f3
category: performance # performance | architecture | tooling | library | pattern | data | ml | workflow
tags: [topic, library]
---

# INSIGHT: [Searchable Title]

## Finding
[Concrete quantitative/empirical fact — never vague "X is better"]

## Evidence
[Numbers, logs, benchmark, or comparison]

## Action Taken
[What changed in code/config, or why nothing changed]

## Applies When / Does NOT Apply When
- **Applies:** [conditions]
- **Does NOT apply:** [boundaries to prevent over-generalization]
```

---

## ADR Template (Provenance + Supersession)

```markdown
---
id: adr_20270101-094612_9c1e
date: YYYY-MM-DD
session: session_20270101-094612_a7f3
status: active # active | superseded
superseded_by: "" # e.g. adr_20270105-140210_f2a1
supersedes: "" # e.g. adr_20270101-094612_9c1e
source: user # user | inferred | assumed | external
confidence: HIGH # HIGH | MEDIUM | LOW
tags: [architecture, topic]
---

# ADR NNN: [Decision Title]

## Context
[Constraints and problem forcing this choice]

## Options Considered
| Option | Pros | Cons |
|---|---|---|

## Decision
[Chosen option + primary reason] — Source: `[user|inferred|assumed|external]`

## Consequences
- ✅ [Enables]
- ⚠️ [Trade-offs / makes harder]

## Revisit When
[Concrete condition that invalidates this ADR]
```

---

## Rules

- 🔴 **Never delete old bugs or ADRs.** Update `status: fixed` on bugs; mark replaced ADRs `status: superseded` with `superseded_by: adr_MMM` and set `supersedes: adr_XXX` on the new ADR.
- 🔴 **Never mark a bug `fixed` without observed verification evidence** (yours or user-confirmed).
- Record **Attempts & Alternatives** cleanly: distinguish ⛔ *hard dead ends* from 🔄 *conditional approaches (`Revisit when: ...`)* so future sessions can revisit promising ideas once constraints change.
- **Compounding prevention:** after fixing a non-trivial bug, add a regression test (or lint/hook if systemic) that guards the invariant — never leave a recurring failure class relying purely on prose memory.
- "Does NOT apply when" in insights prevents over-generalization.
- After creating or updating a file, run `python .agents/skills/project-memory/scripts/brain_tool.py index` (or `sync` at task end) so `INDEX.md` stays accurate.
