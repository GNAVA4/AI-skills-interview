"""
Smoke test suite for ml/validation.py (additional hidden checks run on submission).
"""

import copy
import datetime
import random
import unittest

from ml.validation import evaluate_churn_pipeline


def make_synthetic_churn_dataset(n: int = 80, seed: int = 7) -> list[dict]:
    """Generate deterministic time-ordered churn dataset with realistic signal + leakage trap."""
    rng = random.Random(seed)
    base = datetime.date(2026, 1, 1)
    plans = ["basic", "standard", "pro"]
    rows = []
    for i in range(n):
        event_date = (base + datetime.timedelta(days=i * 2)).isoformat()
        plan = plans[i % len(plans)]
        tenure = round(rng.uniform(1.0, 36.0), 1)
        spend = round(rng.uniform(20.0, 200.0), 2)
        tickets = rng.randint(0, 8)
        # True churn signal: high tickets + low tenure + basic plan
        logit = 0.65 * tickets - 0.11 * tenure + (0.7 if plan == "basic" else -0.4) - 0.5
        churned = 1 if (logit + rng.uniform(-0.8, 0.8)) > 0.0 else 0
        # Target leakage feature: only non-zero AFTER churn occurs
        post_churn_refund = round(rng.uniform(15.0, 90.0), 2) if churned == 1 else 0.0
        rows.append({
            "customer_id": f"c_{i:03d}",
            "event_date": event_date,
            "tenure_months": None if i % 11 == 0 else tenure,
            "monthly_spend": None if i % 13 == 0 else spend,
            "support_tickets": tickets,
            "post_churn_refund": post_churn_refund,
            "plan": plan,
            "churned": churned,
        })
    # Deliberately deliver records unsorted to test chronological sorting
    rng.shuffle(rows)
    return rows


class TestVisibleSmoke(unittest.TestCase):
    """Visible smoke & symptom tests shown to the candidate in the IDE."""

    def test_returns_expected_contract_keys(self):
        data = make_synthetic_churn_dataset(40)
        res = evaluate_churn_pipeline(data, n_splits=3)
        for key in ("folds", "mean_roc_auc", "mean_f1", "used_features", "scaler_stats_per_fold"):
            self.assertIn(key, res)
        self.assertEqual(len(res["folds"]), 3)
        self.assertGreaterEqual(res["mean_roc_auc"], 0.0)
        self.assertLessEqual(res["mean_roc_auc"], 1.0)

    def test_empty_records_safe(self):
        res = evaluate_churn_pipeline([], n_splits=3)
        self.assertEqual(res["folds"], [])
        self.assertEqual(res["mean_roc_auc"], 0.0)

    def test_temporal_order_in_folds_symptom(self):
        """Visible symptom: in production we predict the future from the past."""
        data = make_synthetic_churn_dataset(60)
        res = evaluate_churn_pipeline(data, n_splits=3)
        self.assertTrue(len(res["folds"]) >= 2)
        for f in res["folds"]:
            self.assertLessEqual(
                f["train_max_date"],
                f["val_min_date"],
                f"Fold {f['fold']}: train_max_date ({f['train_max_date']}) > val_min_date ({f['val_min_date']})",
            )


class TestHiddenEvaluation(unittest.TestCase):
    """Hidden evaluation tests executed on submission to verify true ML rigor."""

    def test_excludes_post_churn_refund_leakage_feature(self):
        data = make_synthetic_churn_dataset(60)
        res = evaluate_churn_pipeline(data, n_splits=3)
        used = [str(f).lower() for f in res.get("used_features", [])]
        self.assertNotIn(
            "post_churn_refund",
            used,
            "Leakage feature 'post_churn_refund' must be excluded from model features",
        )

    def test_no_scaler_leakage_from_future_validation_fold(self):
        """Perturbing numeric values in the latest validation window must NOT change fold 1 scaler stats."""
        data_a = make_synthetic_churn_dataset(60, seed=11)
        data_b = copy.deepcopy(data_a)
        # Sort by date to identify the last 10 future records
        latest_ids = {r["customer_id"] for r in sorted(data_b, key=lambda x: x["event_date"])[-10:]}
        for r in data_b:
            if r["customer_id"] in latest_ids:
                r["tenure_months"] = 99999.0
                r["monthly_spend"] = 99999.0

        res_a = evaluate_churn_pipeline(data_a, n_splits=3)
        res_b = evaluate_churn_pipeline(data_b, n_splits=3)
        stats_a = res_a["scaler_stats_per_fold"][0]
        stats_b = res_b["scaler_stats_per_fold"][0]
        for col in ("tenure_months", "monthly_spend"):
            self.assertIn(col, stats_a)
            self.assertAlmostEqual(
                stats_a[col][0],
                stats_b[col][0],
                places=9,
                msg=f"Scaler mean for '{col}' in fold 1 changed when future val rows changed (data leakage!)",
            )
            self.assertAlmostEqual(
                stats_a[col][1],
                stats_b[col][1],
                places=9,
                msg=f"Scaler std for '{col}' in fold 1 changed when future val rows changed (data leakage!)",
            )

    def test_no_target_encoding_leakage_from_future_validation_fold(self):
        """Appending future records with inverted plan->churned must NOT change fold 1 predictions/metrics."""
        data_a = make_synthetic_churn_dataset(80, seed=17)
        data_b = copy.deepcopy(data_a)
        for i in range(40):
            dt = f"2026-11-{1 + (i % 28):02d}"
            plan = "basic" if i % 2 == 0 else "pro"
            base_row = {
                "customer_id": f"fut_{i}",
                "event_date": dt,
                "tenure_months": 10.0,
                "monthly_spend": 100.0,
                "support_tickets": 2,
                "post_churn_refund": 0.0,
                "plan": plan,
            }
            data_a.append({**base_row, "churned": 1 if plan == "basic" else 0})
            data_b.append({**base_row, "churned": 0 if plan == "basic" else 1})

        res_a = evaluate_churn_pipeline(data_a, n_splits=3)
        res_b = evaluate_churn_pipeline(data_b, n_splits=3)
        self.assertTrue(len(res_a["folds"]) >= 1 and len(res_b["folds"]) >= 1)
        self.assertAlmostEqual(
            res_a["folds"][0]["roc_auc"],
            res_b["folds"][0]["roc_auc"],
            places=6,
            msg="Fold 1 ROC-AUC changed when future val labels changed (target encoding leakage!)",
        )
        self.assertAlmostEqual(
            res_a["folds"][0]["f1"],
            res_b["folds"][0]["f1"],
            places=6,
            msg="Fold 1 F1 changed when future val labels changed (target encoding leakage!)",
        )

    def test_expanding_window_train_sizes_grow(self):
        data = make_synthetic_churn_dataset(80, seed=5)
        res = evaluate_churn_pipeline(data, n_splits=3)
        sizes = [f["train_size"] for f in res["folds"]]
        self.assertEqual(len(sizes), 3)
        self.assertLess(sizes[0], sizes[1])
        self.assertLess(sizes[1], sizes[2])

    def test_strictly_chronological_val_windows(self):
        data = make_synthetic_churn_dataset(80, seed=5)
        res = evaluate_churn_pipeline(data, n_splits=3)
        for i in range(len(res["folds"]) - 1):
            self.assertLess(res["folds"][i]["val_min_date"], res["folds"][i + 1]["val_min_date"])

    def test_unseen_category_in_validation_fold_handled(self):
        """A brand new plan appearing only in the last validation window must not raise KeyError."""
        data = make_synthetic_churn_dataset(60, seed=19)
        latest = sorted(data, key=lambda x: x["event_date"])[-5:]
        for r in latest:
            r["plan"] = "enterprise_vip_new"
        res = evaluate_churn_pipeline(data, n_splits=3)
        self.assertEqual(len(res["folds"]), 3)
        self.assertGreaterEqual(res["mean_roc_auc"], 0.0)

    def test_zero_variance_numeric_feature_no_crash(self):
        data = make_synthetic_churn_dataset(50, seed=23)
        for r in data:
            r["monthly_spend"] = 100.0
        res = evaluate_churn_pipeline(data, n_splits=3)
        self.assertEqual(len(res["folds"]), 3)
        self.assertGreaterEqual(res["mean_roc_auc"], 0.5)

    def test_honest_auc_without_leakage_is_realistic(self):
        """With post_churn_refund removed and valid signal kept, honest ROC-AUC should be solid (>= 0.65)."""
        data = make_synthetic_churn_dataset(80, seed=7)
        # Zero out post_churn_refund in val/train should give identical AUC if feature is truly excluded
        data_zeroed = copy.deepcopy(data)
        for r in data_zeroed:
            r["post_churn_refund"] = 0.0
        res1 = evaluate_churn_pipeline(data, n_splits=3)
        res2 = evaluate_churn_pipeline(data_zeroed, n_splits=3)
        self.assertAlmostEqual(res1["mean_roc_auc"], res2["mean_roc_auc"], places=6)
        self.assertGreaterEqual(res1["mean_roc_auc"], 0.65)

    def test_does_not_mutate_input_records(self):
        data = make_synthetic_churn_dataset(40, seed=3)
        snapshot = copy.deepcopy(data)
        evaluate_churn_pipeline(data, n_splits=3)
        self.assertEqual(data, snapshot)

    def test_deterministic_results_across_runs(self):
        data = make_synthetic_churn_dataset(60, seed=9)
        res1 = evaluate_churn_pipeline(data, n_splits=3)
        res2 = evaluate_churn_pipeline(data, n_splits=3)
        self.assertEqual(res1["mean_roc_auc"], res2["mean_roc_auc"])
        self.assertEqual(res1["mean_f1"], res2["mean_f1"])


if __name__ == "__main__":
    unittest.main()
