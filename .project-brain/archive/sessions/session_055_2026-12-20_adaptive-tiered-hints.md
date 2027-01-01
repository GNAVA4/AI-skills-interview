# Session 055 — 2026-12-20 — Push `1e885c2` + Adaptive Tiered Hints (L1/L2/L3, Training Only) (`?v=89`)

**Session Intent:** Commit & push Sessions 052–054 (`1e885c2`), retire the separate «Начать с наставником» (`2.5`) CTA, and implement Adaptive Tiered Hints (L1/L2/L3) strictly in Training Mode (`2.3`), disabled a priori in Interview Mode (`3.5`).

## Changes Made
1. **Git Push**: committed & pushed Sessions 052–054 as `1e885c2` to `origin/main`.
2. **`backend/grader.py`**:
   - Added `HINT_LEVEL_PENALTIES = {1: 4, 2: 10, 3: 22}` (`HINT_MAX_TOTAL_PENALTY = 45`).
   - Parsed `sessionMode` + `hintsTaken` in `extract_telemetry()` — strictly zeroed/ignored when `sessionMode == "interview"`.
   - Added per-level guardrails in `apply_calibration_guardrails()`:
     - `L1`: `Эффективность ≤ 4/5`
     - `L2`: `Эффективность` + domain diagnostic/error/edge metrics `≤ 3/5`
     - `L3`: `Постановка запроса`, `Диагностика инцидента` / `Работа с данными`, `Эффективность ≤ 2/5`
   - Subtracted `hint_penalty` from `total_score` (and capped `<= 60` for `2+` L3 hints); returned `hintPenalty`, `hintsTaken`, `hintsSummary` and appended `Подсказки: ...` to report `meta`.
3. **`frontend/metrics-catalog.js`, `frontend/js/native-dashboard.js`, `frontend/enhancements.js`, `frontend/index.html` (`?v=89`)**:
   - Added `tieredHintsByTask` (L1 / L2 / L3) for all 6 runnable tasks.
   - Removed separate «Начать с наставником» button from `2.2` Task Condition; updated info fact to `Подсказки: Адаптивные (L1–L3)`.
   - Added `#ws-tiered-hint-btn`, stuck-detection banner (`>= 2` consecutive gated AI turns or `>= 2` failed test runs), and `openTieredHintModal()` in `2.3` Training IDE ONLY (never rendered or sent when `isInterview` / `sessionMode === "interview"`).
   - Updated score breakdown formula modal to display `− ${hintPen} (подсказки)`.

## Verification Evidence
- Tiered hints & interview exclusion test: `No hints = 100`, `L1 = 95 (−4)`, `L2 = 77 (−10)`, `L3 = 55 (−22)`, `2×L3 = 33 (−44)`, `Interview = 100 (pen=0)` → **`TIERED_HINTS_AND_INTERVIEW_EXCLUSION_OK`**.
- `node --check` on `enhancements.js`, `metrics-catalog.js`, `js/native-dashboard.js`: exit code `0`.
- `python benchmarks/eval_calibration_v2.py --offline`: **`OVERALL: ALL PASS`**.
