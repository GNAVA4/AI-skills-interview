---
name: verify-and-ship
description: >
  Pre-commit verification, security/secrets hygiene, UI/browser validation, and clean git shipping.
  Trigger when preparing to finish a non-trivial task, review a diff before commit, commit/push changes,
  or ship frontend/backend updates. Respects user choice on .env files, commit message style, and
  whether .project-brain/ is tracked in git.
---

# Verify & Ship (Pre-Commit, Security & UI Gate)

Final quality and safety pass before declaring work ready to commit or ship.

---

## 1. Automated & Fresh-Context Verification

1. Run the project's fast test/lint gate (`AGENTS.md` → Project Snapshot) and observe real output (**Evidence over Claims**).
2. For non-trivial or multi-file changes, invoke the `diff-reviewer` subagent so an independent context audits the diff against active ADRs, edge cases, and silent magic constants.
3. Verify every newly introduced constant/threshold/limit was either approved by the user or documented inline + in your closing summary.

---

## 2. Secrets, `.env` & Code Hygiene Check

Inspect `git status --short` and `git diff` (staged + unstaged):
- **Secrets / credentials scan:** check for accidental API keys, private tokens, passwords, or hardcoded credentials in code/config.
- **🔴 `.env` files — ASK, never assume either way:**
  - Never silently commit `.env` files containing secrets, **and** never blindly refuse if the user intentionally tracks a template/dev `.env`.
  - If any `.env*` file is modified or staged → STOP and ask:
    > "I see `.env` (or `<file>`) in the workspace changes. Should this be committed intentionally, or left untracked / ignored?"
- **Debug leftovers:** check for accidental `print(...)`, `console.log(...)`, commented-out blocks, or temporary scratch files introduced during debugging.

---

## 3. UI / Frontend Verification (When UI Changed)

If the task modified HTML, CSS, JS/TS UI, or visual layout:
- Never claim "UI fixed" purely from reading code.
- Verify in a live browser (or ask the user to verify and mark `pending_verification`):
  - Zero new console errors or uncaught exceptions.
  - Affected screen/flow renders and interacts correctly.
  - Check desktop + narrow/mobile viewport if layout/responsiveness was touched.

---

## 4. Clean Commits & `.project-brain/` Git Policy

- **Human-readable commit messages:** match the repository's existing commit style (clear, concise summary of *what* and *why* for human teammates). Do **NOT** force `.project-brain/` session IDs into commit messages unless the user explicitly asks for them.
- **Do NOT assume `.project-brain/` belongs in git:**
  - Many projects keep `.project-brain/` strictly local (in `.gitignore` or unstaged) so agent working memory doesn't clutter the team's git history.
  - Before staging/committing `.project-brain/` files, check `.gitignore` and git history (`git log -n 1 -- .project-brain`). If `.project-brain/` is not already tracked in this repo, leave it unstaged or ask the user whether they want project memory committed.
- **Never auto-create branches or force-push:** stay on the user's current branch unless they ask to branch; confirm before pushing if not explicitly requested.
- **Release active session claim** (if one was created):
  ```bash
  python .agents/skills/project-memory/scripts/brain_tool.py release <claim_id>
  ```
