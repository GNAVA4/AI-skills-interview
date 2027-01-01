# Session 041 — Separate AI Metric Re-Evaluation from Manual Score Override on Reports (2.4 & 4.3)
_Date: 2026-12-19_

## Session Intent
Separate adding/removing/re-weighting metrics with full **AI re-evaluation** from manual `0–5` score overrides on candidate/training reports (`4.3` and `2.4`), so recruiters can add/remove any metric from the 31-metric catalog and have the LLM judge re-analyze the candidate's transcript, code, and tests from scratch.

## Changes Made
- **`backend/grader.py`**:
  - In `call_lmstudio_judge`: inject optional `description` from each `customMetrics` item directly into the LLM judge system prompt so any newly added metric from the 31-metric catalog is evaluated against its exact definition.
- **`frontend/enhancements.js`**:
  - Added `buildCandidateEvalPayloadForReport(targetScreen, customMetrics, codeWeight)` to construct real `/api/ai/evaluate` payloads for both live training reports (`2.4`) and recruiter candidate reports (`4.3`, using `CAT.candidateTranscripts`).
  - Split `renderEditScoreModal` (`114:12554`) into 2 clean tabs:
    - **«Состав метрик и ИИ-пересчёт»** (`metrics`): add/remove metrics (`+ Добавить метрику`, `✕`), switch profile presets, adjust weights & `codeWeight`, newly added metrics badged `Новая · оценит ИИ`, and **`Пересчитать с ИИ`** button calling `AI.evaluateAttemptBackend(...)` with loading spinner and instant report update (`appApi.reloadCurrent()`).
    - **«Ручная правка баллов»** (`manual`, on `4.3`): dedicated strictly to manual `0–5` score overrides + reason note + `Сохранить ручную оценку`.
  - Fixed `[data-r43-edit]` in `enhanceCandidateReportExtras` to open directly on the `manual` tab.
  - Exported `openReportMetricsModal(tab)` and merged `verdict`, `codeWeight`, `aiRecalculated`, `graderSource` in `getEffectiveReport()`.
- **`frontend/js/native-engines.js`, `frontend/css/native.css`, `frontend/index.html`**:
  - Added **«Настроить метрики (ИИ)»** button in the «Навыки» header on both `2.4` and `4.3`, and distinct `Пересчитано ИИ` vs `Скорректировано командой` badges.
  - Added `.es-tabs`, `.es-tab`, `.es-new-tag`, `.es-ai-loading` styles; bumped assets to `?v=78`.

## Evidence
- `python -m py_compile backend\grader.py` + `node --check frontend\enhancements.js frontend\js\native-engines.js`: exit `0`.
- `python -u benchmarks\eval_calibration_v2.py --offline`: **14/14 PASS** + **8/8 invariants (A–H) PASS**.
- External Chrome CDP (`verify_ai_recalc_modal.mjs`): `tab1.ok=true`, `recalcRes.ok=true` (`hasNewMetric=true`, `hasAiBadge=true`, `sentDesc=true`, `metricCount=7`), `tab2.ok=true` (`activeTab="manual"`), `errors=[]`; visually verified `modal_43_ai_recalc_tab.png` and `modal_43_manual_tab.png`.
