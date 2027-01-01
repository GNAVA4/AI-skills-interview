---
name: systematic-debugging
description: >
  Disciplined 4-phase root-cause debugging workflow (Reproduce -> Root Cause -> Surgical Fix -> Verify).
  Trigger whenever something crashes, errors, fails tests, leaks data, or produces unexpected output
  instead of applying trial-and-error edits. Integrates with log-investigator and diff-reviewer subagents.
---

# Systematic Debugging (v2)

When something breaks, **do not guess-and-patch**. Execute four phases strictly in order.
🔴 **HARD GATE:** No code fix before reproduction and confirmed root cause.

---

## Phase 1: Reproduce

You cannot verify a fix for a failure you cannot trigger.
1. Obtain a minimal, deterministic reproduction (failing unit test, exact CLI command, or concrete input).
2. **Offload heavy noise:** If the failure involves huge logs, multi-test cascades, or long stack traces, delegate initial triage to the `log-investigator` subagent so the main context stays clean.
3. 🔴 **Expensive/long reproduction gate:** If reproducing takes hours, touches large datasets, or risks crashing the environment, STOP and ask the user whether to run a smaller slice or have them share logs.
4. Confirm you observe the **exact same failure** reported, not a different error.

---

## Phase 2: Find Root Cause

Symptoms are not causes.
1. Trace backward from the failing line to where the invalid state/value originates.
2. Check `.project-brain/` via `brain_tool.py search "<module/symptom>"` or `memory-archaeologist` — verify this isn't a known landmine or previously tried dead end.
3. Form explicit hypotheses and test them with targeted reads/logging/assertions before editing production logic.
4. 🔴 Do not move to Phase 3 until you can state: **"Root cause is X, evidenced by Y."** If stuck after disciplined investigation, present observed facts and options to the user rather than papering over the symptom.

---

## Phase 3: Fix the Cause, Not the Symptom

1. Fix the true root cause — swallowing exceptions (`except: pass`) or patching downstream symptoms is forbidden.
2. **Surgical change:** modify only what is needed; one variable at a time; no bundled refactoring.
3. Check whether any new constant/threshold/timeout is introduced — apply 🔴 **No Silent Magic Values** (ask or justify inline + in final report).
4. Note if the same defect pattern exists elsewhere — flag it to the user rather than doing unrequested drive-by edits.

---

## Phase 4: Verify (With Evidence)

1. Re-run the Phase 1 reproduction — confirm it now passes.
2. Run the relevant/full test suite — confirm zero regressions.
3. For non-trivial fixes, invoke `diff-reviewer` for a fresh-context audit.
4. 🔴 **Evidence over Claims:** report exact commands and observed outputs. For slow/prod-only verifications, ask who will run it and keep status `pending_verification` in `OPEN.md` + `STATE.json` until confirmed.

---

## Post-Fix Memory

For any non-trivial bug, trigger `project-bugs-insights` to record symptom, root cause, **failed approaches**, fix, evidence, and prevention.

---

## Iron Rules

| 🔴 Rule | Why |
|---|---|
| No fix before reproduction | Prevents fixing the wrong thing |
| No fix before root cause | Symptom patches spawn downstream bugs |
| One change at a time | Bundled edits hide causality |
| No "fixed" without evidence | "Should work" ships regressions |
| Offload giant logs to `log-investigator` | Prevents context rot mid-investigation |
