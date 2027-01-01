---
trigger: model_decision
description: Apply when planning multi-file changes, investigating large logs, auditing diffs, or searching deep project history.
---

# Subagent Delegation & Context Hygiene

Keep the main conversation context clean (target <40% window utilization on long tasks).

1. **Offload heavy reading:** Do not dump 20+ old session files or multi-thousand-line logs into the main thread. Spawn `memory-archaeologist` for `.project-brain/` history lookups and `log-investigator` for noisy logs/traces.
2. **Fresh-context review before closing non-trivial tasks:** After tests pass on a multi-file or behavior-changing edit, invoke `diff-reviewer` so an independent context inspects the diff for ADR violations, hidden magic constants, scope creep, and missing verification.
3. **Respect the break-even rule:** Do not spawn subagents for trivial 1-file lookups or 2-line edits — cold-start overhead is only worth it when the subtask would otherwise pollute the main context with thousands of tokens.
4. **Pass bounded briefs:** Every subagent brief must specify the exact question, scope, and desired output format (e.g., max 15 bullets with file paths and line numbers).
