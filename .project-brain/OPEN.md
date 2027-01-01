# OPEN — Active Tasks & Backlog
_Last updated: 2027-01-01 (Session 070)_

## Completed Recently
- [x] **Session 067**: Switched entire project to Qwen 4 (`qwen4-35b-a3b-m-3`, `a7e30f0`, `?v=100`).
- [x] **Session 068**: Fixed 6 user QA issues (`080b351`, `?v=101`, 16/16 tests PASS).
- [x] **Session 069**: Added 2 A/B stratification tasks (`ab_campaign_design`, `ab_splitter_debug`) + `ab_analytics` profile (`0f4b42e`, `?v=102`, pushed to `origin/main`).
- [x] **Session 070**: Fixed all 8 user QA feedback items (`67f3e25`, `?v=103`, pushed to `origin/main`: dataset example preservation, off-topic Rule 10, zero-token AI failure accounting, stuck-banner `renderComposer` fix + gender-neutral labels, LeetCode `[ Чат | Код ]` toggle + wider editor, single-scroll code editor alignment, Socratic-gate autonomy + test-run fairness, chronological «Путь решения»; 16/16 DB/security tests + 14/14 calibration + JS syntax + targeted checks PASS).

## Pending / Next
- [ ] Update `LLM_MODEL=qwen4-35b-a3b-m-3` in Render Dashboard Environment Variables (optional cleanup; server auto-aliases `qwen3.6-35b-a3b-code` → `qwen4-35b-a3b-m-3`).
- [ ] User live verification on Render + Turso (`?v=103`: live LLM dataset example / off-topic response, browser editor selection after line 130, LeetCode layout switcher, «Без подсказки» dismiss) — who verifies: `user`, since session 070.
