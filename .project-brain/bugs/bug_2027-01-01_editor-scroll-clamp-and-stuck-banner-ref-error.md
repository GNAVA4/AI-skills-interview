# BUG: Code Editor Post-Line-130 Selection Drift & Stuck-Banner Unclickable Dismiss (`ReferenceError`)
_Filed: 2027-01-01 session 070 | Severity: high | Status: fixed_

## Symptom
1. Selecting text in the editable Python file (e.g., `ml/validation.py`) drifted vertically by ~1 line (~17px) after line ~130 when scrolled near the bottom.
2. Clicking «Разберусь сам» on the stuck-hint banner did nothing (banner never disappeared).
3. Asking `"Напиши пример датасета из этого задания (где-то 5 записей)"` stripped the sample rows and showed all 3 decision-gate errors.

## Root Cause
1. **Editor drift**: `.cv-ed-ta` had `overflow: auto` (rendering a ~17px horizontal scrollbar at the bottom on Windows Chromium), whereas `.cv-ed-pre` and `.cv-ed-gutter` had `overflow: hidden` (no horizontal scrollbar). Therefore `pre.scrollHeight - pre.clientHeight` was 17px smaller than `ta.scrollHeight - ta.clientHeight`; scrolling past line ~130 clamped `pre.scrollTop` early while `ta.scrollTop` kept scrolling 17px further.
2. **Stuck banner**: `#ws-stuck-dismiss` click handler (`enhancements.js:4141`) and hint-unlock callback (`enhancements.js:3932`) called nonexistent `renderComposer()` instead of `renderClaudeStyleComposer()`, throwing a silent `ReferenceError`.
3. **Dataset gating**: `_CODE_REQUEST_RE` matched `"Напиши"` and `extract_python_block()` fell back to extracting any fenced Python block even without `def <preferred_fn>` or any `def`/`class` statement, stripping sample rows and triggering `apply_gate()`.

## Fix
1. Replaced dual-scroll synchronization with a single `.cv-editor-scroll` scroll container containing sticky `.cv-ed-gutter` and full-content-height `.cv-ed-pre` + `.cv-ed-ta` (`overflow: hidden`) so zero scroll clamping can occur (`frontend/code-view.js`, `frontend/styles.css`).
2. Replaced both `renderComposer()` calls with `renderClaudeStyleComposer()` (`frontend/enhancements.js`).
3. Added `_is_data_example_request()` and `_looks_like_solution_code()` in `backend/assistant.py` so sample data blocks stay inline in chat and never trigger the code gate.

## Verification
- `node --check` (`ALL_JS_SYNTAX: PASS`), `benchmarks/test_db_auth_security.py` (16/16 OK), `benchmarks/eval_calibration_v2.py --offline` (14/14 PASS), `verify_feedback8.py` (`ALL_BACKEND_FEEDBACK_CHECKS: PASS`), zero stray `renderComposer(` references.

## Prevention
- Never synchronize independent `scrollTop`/`scrollLeft` between `<textarea overflow:auto>` and `<pre overflow:hidden>` — always use a single scroll container.
- Always run a grep/lint check when renaming UI render functions inside `enhancements.js`.
