# CONTEXT — AI-skills-interview (R&D)
_Last updated: 2027-01-02 (Session 071, ?v=105)_

## Current State
- **Branch**: `main` (Session 071 `?v=105` committing & pushing to `origin/main`).
- **8 runnable tasks** in `tasks/registry.py` (3 Бэкенд + 5 Данные и ML) and **4 metric profiles** (`core_6`, `ml_data`, `backend_incident`, `ab_analytics`).
- **Session 071 (`?v=105`)**:
  - **Backend & Runners**: Added A/B domain tokens to `grader.py` + filtered failed AI turns before LLM judge; fixed `demo/reset` attempt orphaning in `db.py`; fixed numbered Socratic questions & `incremental_mode` in `assistant.py`; added SSE disconnect guard & stateless interview-bypass guard (`JOIN candidates`) in `server.py`; added atomic `409` double-submit guard + rollback & atomic `seq` in `attempts.py`; fixed 1:N blank-name overwrite & strict email regex in `hiring.py`; added `duration` to `wallet_concurrency`/`demand_forecast` & `json.loads`/whitespace `sys.exit(0)` protection across all 8 runners; added `team_tasks` table + `/api/team-tasks` CRUD (`GET/POST/PATCH/DELETE`).
  - **Frontend**: Fixed same-screen `navigateTo({ force: true })` (restores `4.3` task switch, hiring decisions, history switch, profile reload); fixed `"Команда найма"` visibility (`activeTeamId`/`activeTeamRole`); fixed `.cv-diff-tab` diff-review telemetry; eliminated guest `401` on `/api/ai/config`; fixed `#ns-sib-menu` clipping, bottom-center `#proto-toast`, responsive workspace pane widths, `.tr-pill strong` strikethrough, `6.2` `95%/5%` formula, leaked Figma numbers, doubled team quotes, and Russian pluralization; wired DB-saved rubric profiles into Invite Wizard `4.2` Step 2 & Task Editor `1:5360`; implemented real DB-backed persistence for Task Editor `1:5360` & Task Bank `5.1` (team-scoped cache cleared on `logout()`); pruned 87 dead non-modal Figma trees from `frontend/screens.js` (`3355.9 KB -> 385.3 KB`, `-88.5%`); added `frontend/js/custom-select.js` replacing native `<select class="ns-select">`.
- **Design feedback**: User noted the 5 Session 071 landing page HTML mockups were overloaded and had inconsistent button sizes; landing `1:1246` remains untouched for a cleaner minimal redesign later.

## Active Rules & ADRs
- `ADR 001`, `ADR 002`, `ADR 004`, `ADR 005`, `ADR 006`, `ADR 007` active.
