---
name: spec-and-plan
description: >
  Lightweight specification and execution planning for genuinely large-scale tasks
  (major new features/subsystems, fixing a batch of interrelated bugs, architectural shifts).
  Do NOT trigger for routine small/medium edits even if they touch multiple files.
---

# Spec & Plan (Large Tasks Only — Zero Bureaucracy)

Turn genuinely large, ambiguous, or multi-stage work into a concise, verifiable contract **before** writing code — without turning routine edits into paperwork.

---

## When to Use vs. When to Skip

- **Use `spec-and-plan` when:**
  - Adding a major new feature, subsystem, or user flow.
  - Fixing a batch of interrelated bugs or doing a cross-cutting architectural refactor.
  - Requirements have multiple interpretations where building the wrong shape would waste hours.
- **SKIP `spec-and-plan` when:**
  - The change is conceptually small/clear even if it touches 5–10 files (renaming a symbol, threading a new field/prop through layers, routine UI tweaks, isolated single-bug fixes). Just state a 1-line **Task Intent** and execute directly.

---

## Lean Planning Protocol

1. **Check parallel work first (do NOT auto-create git branches):**
   - Check `.project-brain/active/` (or run `brain_tool.py status`).
   - If another session is active on overlapping files, OR the upcoming change is high-risk, **warn the user** so *they* decide whether they want a separate git branch or to work on the current branch. Never create extra branches silently.
2. **Pull only relevant context:**
   - Read hot memory (`STATE.json`, `CONTEXT.md`, `OPEN.md`) + targeted `brain_tool.py search` (or `memory-archaeologist`) for ADRs/landmines affecting this area.
3. **Create a compact plan file (keep under ~40 lines):**
   ```bash
   python .agents/skills/project-memory/scripts/brain_tool.py new plan --slug "<short-topic>" --tags "<tags>"
   ```
   Include ONLY high-signal sections:
   - **Goal & Acceptance Criteria:** concrete, observable definition of done (tests, behavior, metrics).
   - **Scope / Out of Scope:** explicitly state what will *not* be touched.
   - **Key Files & Decisions:** files expected to change + any open questions/constants (`Tier 1` magic values) to confirm upfront.
   - **Ordered Steps + Verify Check:** 3–7 bite-sized steps, each with a concrete verification command/check.
4. **Confirm before coding:**
   - Present the concise plan (or open tradeoffs) to the user and get alignment before large edits.
5. **Register a session claim (if working in parallel):**
   ```bash
   python .agents/skills/project-memory/scripts/brain_tool.py claim --intent "<goal>" --files "path1,path2"
   ```
6. **Use the plan as the review benchmark:**
   - Check off steps with evidence as you go; pass the plan path to `diff-reviewer` at the end so the reviewer verifies the implementation actually meets every acceptance criterion.
