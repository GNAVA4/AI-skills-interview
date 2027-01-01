# Bug: Raw fenced-code wall in chat + score/criteria contradiction in report breakdown
- **ID**: `bug_2026-12-12_raw-fenced-code-noise-and-criteria-mismatch`
- **Severity**: high
- **Status**: fixed (Session 023)

## Symptom
1. AI assistant messages sometimes displayed the entire Python file as a garbled inline `<code>` wall right above `read_file`/`edit_file` cards.
2. Report skills showed contradictory breakdowns (e.g. `3/5` with `4 ✓` green checks and `orders/dedupe.py` text on `data_cleaning`).

## Root Cause
1. `backend/assistant.py` used `re.sub(r"```...```", "", visible_final) or visible_final`, falling back to raw fenced code when no prose existed; `frontend/enhancements.js` (`fmtText`) matched `` /`([^`]+)`/g `` across triple backticks.
2. `backend/grader.py` (`build_metric_criteria`) built static regex-only criteria (with hardcoded `orders/dedupe.py`) independent of the LLM Judge's score/why, and `enhancements.js` fell back to static `CAT.radarReports` criteria.

## Fix
- Replaced raw-fence fallback in `run_assistant_turn()` with `Подготовил изменения для \`<file>\`.` and added fenced-block-first parsing (`fmtChatText` / `fmtText`).
- Added LLM `checks` + `reconcile_metric_criteria()` in `backend/grader.py`, made `build_metric_criteria()` task-aware, and disabled static Figma `CAT.radarReports` fallback when `report.hasCustomChanges` is true.
