---
trigger: model_decision
description: Apply when working on ML, data pipelines, analytics, evaluations, LLM prompts, or probabilistic systems.
---

# ML, Data & Probabilistic Work Rules

1. **Pin metric and validation before modeling:** Confirm target metric, split strategy (Stratified / Group / TimeSeries), and leakage boundaries before fitting any model or running evals.
2. **Baseline before complexity:** Start with one simple, explainable baseline on honest CV. Only add ensembles, tuning, or extra pipeline stages if they measurably beat the baseline on the same folds.
3. **One variable per experiment:** Never change features, splitter, model, and thresholds in one edit — keep deltas attributable.
4. **Uncertainty is data:** Report distributions, fold spread, sample size, and train/CV/holdout gaps — never just "accuracy 0.91" or "prompt works".
5. **No default-threshold blindness:** Never silently keep `threshold=0.5`, arbitrary `n_splits`, or unvalidated `learning_rate`/`n_estimators` without explaining or asking.
6. **Document data reality:** Record dirty fields, skew, partitioning traps, and scale landmines in `.project-brain/DATA.md`.
