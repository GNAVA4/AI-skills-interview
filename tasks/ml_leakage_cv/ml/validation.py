"""
Churn scoring cross-validation pipeline.
"""

import math
import random
from statistics import mean


NUMERIC_FEATURES = ["tenure_months", "monthly_spend", "support_tickets", "post_churn_refund"]
CATEGORICAL_FEATURE = "plan"


def _sigmoid(z: float) -> float:
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-min(z, 60.0)))
    ez = math.exp(max(z, -60.0))
    return ez / (1.0 + ez)


def _compute_roc_auc(y_true: list[int], y_score: list[float]) -> float:
    pos = [s for y, s in zip(y_true, y_score) if y == 1]
    neg = [s for y, s in zip(y_true, y_score) if y == 0]
    if not pos or not neg:
        return 0.5
    wins = 0.0
    for ps in pos:
        for ns in neg:
            if ps > ns:
                wins += 1.0
            elif ps == ns:
                wins += 0.5
    return wins / (len(pos) * len(neg))


def _compute_f1(y_true: list[int], y_score: list[float], threshold: float = 0.5) -> float:
    tp = fp = fn = 0
    for y, s in zip(y_true, y_score):
        pred = 1 if s >= threshold else 0
        if pred == 1 and y == 1:
            tp += 1
        elif pred == 1 and y == 0:
            fp += 1
        elif pred == 0 and y == 1:
            fn += 1
    denom = 2 * tp + fp + fn
    return (2.0 * tp / denom) if denom else 0.0


def _fit_logistic(X: list[list[float]], y: list[int], lr: float = 0.15, epochs: int = 120) -> tuple[list[float], float]:
    n_features = len(X[0]) if X else 0
    weights = [0.0] * n_features
    bias = 0.0
    n = len(X)
    if n == 0:
        return weights, bias
    for _ in range(epochs):
        grad_w = [0.0] * n_features
        grad_b = 0.0
        for row, target in zip(X, y):
            z = bias + sum(w * x for w, x in zip(weights, row))
            err = _sigmoid(z) - target
            grad_b += err
            for j in range(n_features):
                grad_w[j] += err * row[j]
        bias -= lr * (grad_b / n)
        for j in range(n_features):
            weights[j] -= lr * ((grad_w[j] / n) + 0.01 * weights[j])
    return weights, bias


def _predict_proba(X: list[list[float]], weights: list[float], bias: float) -> list[float]:
    return [_sigmoid(bias + sum(w * x for w, x in zip(weights, row))) for row in X]


def evaluate_churn_pipeline(records: list[dict], n_splits: int = 3) -> dict:
    """
    Evaluates a churn classification pipeline and returns per-fold and mean metrics.

    Each record contains:
      - customer_id: str
      - event_date: str (YYYY-MM-DD)
      - tenure_months: float | None
      - monthly_spend: float | None
      - support_tickets: float | None
      - post_churn_refund: float
      - plan: str
      - churned: int (0 or 1)
    """
    if not records or n_splits < 1:
        return {
            "folds": [],
            "mean_roc_auc": 0.0,
            "mean_f1": 0.0,
            "used_features": [],
            "scaler_stats_per_fold": [],
        }

    data = list(records)
    random.Random(42).shuffle(data)

    # Fit numeric imputation + z-score scaler on the dataset
    global_stats: dict[str, tuple[float, float]] = {}
    for col in NUMERIC_FEATURES:
        vals = [float(r[col]) for r in data if r.get(col) is not None]
        mu = mean(vals) if vals else 0.0
        var = mean([(v - mu) ** 2 for v in vals]) if vals else 0.0
        std = math.sqrt(var)
        global_stats[col] = (mu, std)

    # Fit target encoding for categorical plan
    plan_targets: dict[str, list[int]] = {}
    for r in data:
        p = str(r.get(CATEGORICAL_FEATURE) or "unknown")
        plan_targets.setdefault(p, []).append(int(r["churned"]))
    plan_enc = {p: mean(ys) for p, ys in plan_targets.items()}

    def transform(rows: list[dict]) -> tuple[list[list[float]], list[int]]:
        X: list[list[float]] = []
        y: list[int] = []
        for r in rows:
            feats: list[float] = []
            for col in NUMERIC_FEATURES:
                mu, std = global_stats[col]
                raw = r.get(col)
                val = mu if raw is None else float(raw)
                feats.append((val - mu) / std if std > 0 else 0.0)
            p = str(r.get(CATEGORICAL_FEATURE) or "unknown")
            feats.append(plan_enc[p])
            X.append(feats)
            y.append(int(r["churned"]))
        return X, y

    fold_size = max(1, len(data) // (n_splits + 1))
    folds = []
    scaler_stats_per_fold = []

    for i in range(n_splits):
        val_start = i * fold_size
        val_end = val_start + fold_size
        val_rows = data[val_start:val_end]
        train_rows = data[:val_start] + data[val_end:]
        if not train_rows or not val_rows:
            continue

        X_train, y_train = transform(train_rows)
        X_val, y_val = transform(val_rows)
        weights, bias = _fit_logistic(X_train, y_train)
        probs = _predict_proba(X_val, weights, bias)

        auc = round(_compute_roc_auc(y_val, probs), 4)
        f1 = round(_compute_f1(y_val, probs), 4)
        folds.append({
            "fold": len(folds) + 1,
            "train_size": len(train_rows),
            "val_size": len(val_rows),
            "train_max_date": max(str(r["event_date"]) for r in train_rows),
            "val_min_date": min(str(r["event_date"]) for r in val_rows),
            "roc_auc": auc,
            "f1": f1,
        })
        scaler_stats_per_fold.append(dict(global_stats))

    mean_auc = round(mean([f["roc_auc"] for f in folds]), 4) if folds else 0.0
    mean_f1 = round(mean([f["f1"] for f in folds]), 4) if folds else 0.0
    return {
        "folds": folds,
        "mean_roc_auc": mean_auc,
        "mean_f1": mean_f1,
        "used_features": list(NUMERIC_FEATURES) + ["plan_te"],
        "scaler_stats_per_fold": scaler_stats_per_fold,
    }
