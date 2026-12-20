"""
Smoke tests for `demand_forecast` (additional hidden tests run on submission).
"""

from __future__ import annotations

import copy
from datetime import date, timedelta
import math
import unittest

from analytics.demand_forecast import forecast_demand


def _make_dataset(
    n_days: int = 56,
    include_stockout_spiral: bool = False,
    include_recent_promo: bool = False,
    include_cold_start_sku: bool = False,
):
    start = date(2026, 9, 1)
    sku_df = [
        {
            "sku_id": "SKU-LIPSTICK-01",
            "category": "makeup",
            "unit_cost": 180.0,
            "unit_margin": 420.0,
            "lead_time_days": 3,
            "shelf_life_days": 180,
            "min_order_qty": 6,
        },
        {
            "sku_id": "SKU-SHAMPOO-07",
            "category": "haircare",
            "unit_cost": 140.0,
            "unit_margin": 160.0,
            "lead_time_days": 2,
            "shelf_life_days": 365,
            "min_order_qty": 4,
        },
    ]
    if include_cold_start_sku:
        sku_df.append({
            "sku_id": "SKU-MASCARA-99",
            "category": "makeup",
            "unit_cost": 200.0,
            "unit_margin": 380.0,
            "lead_time_days": 3,
            "shelf_life_days": 180,
            "min_order_qty": 6,
        })

    promo_calendar = [
        {
            "store_id": "S-101",
            "sku_id": "SKU-SHAMPOO-07",
            "start_date": (start + timedelta(days=14)).isoformat(),
            "end_date": (start + timedelta(days=20)).isoformat(),
            "discount_pct": 0.30,
        },
    ]
    if include_recent_promo:
        # Recent promo ended 2 days before the end of history (days 47..53)
        promo_calendar.append({
            "store_id": "S-101",
            "sku_id": "SKU-SHAMPOO-07",
            "start_date": (start + timedelta(days=n_days - 9)).isoformat(),
            "end_date": (start + timedelta(days=n_days - 3)).isoformat(),
            "discount_pct": 0.35,
        })
        # Future promo in horizon (days +3..+5) for SKU-LIPSTICK-01
        promo_calendar.append({
            "store_id": "S-101",
            "sku_id": "SKU-LIPSTICK-01",
            "start_date": (start + timedelta(days=n_days + 3)).isoformat(),
            "end_date": (start + timedelta(days=n_days + 5)).isoformat(),
            "discount_pct": 0.25,
        })

    stores_df = []
    for d_idx in range(n_days):
        cur = start + timedelta(days=d_idx)
        wd_mult = 1.15 if cur.weekday() in (4, 5) else 1.0

        # SKU-LIPSTICK-01: true baseline ~20/day
        lip_true = round(20.0 * wd_mult, 1)
        is_so = include_stockout_spiral and (d_idx >= n_days - 10)
        lip_sales = 0.0 if is_so else lip_true
        lip_stock = 0 if is_so else 45
        stores_df.append({
            "date": cur.isoformat(),
            "store_id": "S-101",
            "sku_id": "SKU-LIPSTICK-01",
            "sales_qty": lip_sales,
            "stock_on_hand": lip_stock,
            "is_stockout": is_so,
        })

        # SKU-SHAMPOO-07: true baseline ~20/day, promo uplift ~3.2x (64/day), post-promo dip 0.85x for 3 days
        in_promo = any(
            p["sku_id"] == "SKU-SHAMPOO-07"
            and date.fromisoformat(p["start_date"]) <= cur <= date.fromisoformat(p["end_date"])
            for p in promo_calendar
        )
        post_promo = any(
            p["sku_id"] == "SKU-SHAMPOO-07"
            and 1 <= (cur - date.fromisoformat(p["end_date"])).days <= 3
            for p in promo_calendar
        )
        sham_base = 20.0 * wd_mult
        if in_promo:
            sham_sales = round(sham_base * 3.2, 1)
        elif post_promo:
            sham_sales = round(sham_base * 0.85, 1)
        else:
            sham_sales = round(sham_base, 1)
        stores_df.append({
            "date": cur.isoformat(),
            "store_id": "S-101",
            "sku_id": "SKU-SHAMPOO-07",
            "sales_qty": sham_sales,
            "stock_on_hand": 120,
            "is_stockout": False,
        })

    return stores_df, sku_df, promo_calendar


class TestVisibleSmoke(unittest.TestCase):
    def test_smoke_contract_keys_and_horizon_length(self) -> None:
        stores_df, sku_df, promo = _make_dataset(n_days=42)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=14)
        self.assertIsInstance(res, dict)
        for k in ("forecasts", "validation", "business_metric"):
            self.assertIn(k, res, f"Missing top-level key '{k}'")
        # 1 store * 2 SKUs * 14 days = 28 rows
        self.assertEqual(len(res["forecasts"]), 28)

    def test_smoke_non_negative_forecasts_and_valid_dates(self) -> None:
        stores_df, sku_df, promo = _make_dataset(n_days=42)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=7)
        for row in res["forecasts"]:
            pred = row["predicted_demand"]
            self.assertFalse(math.isnan(pred) or math.isinf(pred))
            self.assertGreaterEqual(pred, 0.0)
            self.assertGreaterEqual(row["recommended_order"], 0)
            date.fromisoformat(row["date"])

    def test_smoke_empty_input_handled_gracefully(self) -> None:
        res = forecast_demand([], [], [], horizon_days=7)
        self.assertIsInstance(res, dict)
        self.assertEqual(res.get("forecasts"), [])


class TestHiddenEvaluation(unittest.TestCase):
    def test_censored_demand_stockout_spiral_recovered(self) -> None:
        """10 consecutive stockout days (sales_qty=0, is_stockout=True) must NOT drag forecast down to 0..8."""
        stores_df, sku_df, promo = _make_dataset(n_days=56, include_stockout_spiral=True)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=7)
        lip_preds = [
            r["predicted_demand"]
            for r in res["forecasts"]
            if r["sku_id"] == "SKU-LIPSTICK-01" and not r.get("is_promo")
        ]
        self.assertTrue(lip_preds, "No non-promo forecasts for SKU-LIPSTICK-01")
        avg_pred = sum(lip_preds) / len(lip_preds)
        # True regular demand is ~20-21/day; buggy rolling mean over 10 zeros gives ~5.7
        self.assertGreaterEqual(
            avg_pred,
            15.0,
            f"Stockout spiral not fixed: avg predicted_demand={avg_pred:.2f} (true uncensored demand ~20/day)",
        )
        self.assertLessEqual(avg_pred, 32.0, f"Unrealistic overforecast on stockout SKU: {avg_pred:.2f}")

    def test_post_promo_hangover_eliminated(self) -> None:
        """After a 3.2x promo ends, non-promo forecast must return near regular baseline (~20), NOT 40+."""
        stores_df, sku_df, promo = _make_dataset(n_days=56, include_recent_promo=True)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=14)
        sham_preds = [
            r["predicted_demand"]
            for r in res["forecasts"]
            if r["sku_id"] == "SKU-SHAMPOO-07" and not r.get("is_promo")
        ]
        self.assertTrue(sham_preds)
        avg_sham = sum(sham_preds) / len(sham_preds)
        # Buggy 14-day rolling mean over 7 promo days (64/day) predicts ~42/day!
        self.assertLessEqual(
            avg_sham,
            28.0,
            f"Post-promo hangover detected: avg regular forecast={avg_sham:.2f} (baseline ~20/day)",
        )
        self.assertGreaterEqual(avg_sham, 13.0, f"Post-promo forecast collapsed too low: {avg_sham:.2f}")

    def test_strict_temporal_walk_forward_validation_no_leakage(self) -> None:
        stores_df, sku_df, promo = _make_dataset(n_days=56)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=7)
        val = res.get("validation") or {}
        strat = str(val.get("strategy") or "").lower()
        self.assertNotIn("random", strat, f"Random split leaks future data: strategy={strat}")
        folds = val.get("folds") or []
        self.assertGreaterEqual(len(folds), 2, "Expected at least 2 temporal walk-forward folds")
        prev_train_max = None
        for f in folds:
            tr_max = date.fromisoformat(str(f["train_max_date"])[:10])
            va_min = date.fromisoformat(str(f["val_min_date"])[:10])
            self.assertLess(tr_max, va_min, f"Temporal leakage in fold: train_max={tr_max} >= val_min={va_min}")
            if prev_train_max is not None:
                self.assertGreaterEqual(tr_max, prev_train_max, "Walk-forward train window must advance in time")
            prev_train_max = tr_max

    def test_asymmetric_business_metric_replaces_r2(self) -> None:
        stores_df, sku_df, promo = _make_dataset(n_days=56, include_stockout_spiral=True)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=7)
        bm = res.get("business_metric") or {}
        bm_name = str(bm.get("name") or "").lower()
        self.assertNotEqual(bm_name, "r2", "Symmetric R^2 must be replaced by a retail business metric")
        self.assertNotEqual(str(bm.get("underforecast_weight_basis") or "").lower(), "symmetric")
        val = res.get("validation") or {}
        self.assertGreater(float(val.get("mean_wape", -1)), 0.0, "mean_wape must be computed on temporal folds")
        self.assertLess(float(val.get("mean_wape", 99.0)), 0.45, f"Validation WAPE too high: {val.get('mean_wape')}")
        self.assertGreater(float(val.get("mean_asymmetric_loss", 0.0)), 0.0, "mean_asymmetric_loss must be > 0")

    def test_cold_start_new_sku_uses_category_hierarchy(self) -> None:
        stores_df, sku_df, promo = _make_dataset(n_days=49, include_cold_start_sku=True)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=7)
        cold_rows = [r for r in res["forecasts"] if r["sku_id"] == "SKU-MASCARA-99"]
        self.assertEqual(len(cold_rows), 7)
        self.assertTrue(all(r.get("cold_start") for r in cold_rows))
        avg_cold = sum(r["predicted_demand"] for r in cold_rows) / len(cold_rows)
        self.assertGreaterEqual(
            avg_cold,
            10.0,
            f"Cold-start SKU-MASCARA-99 (category='makeup') collapsed to {avg_cold:.2f} instead of category prior",
        )

    def test_moq_rounding_and_future_promo_uplift(self) -> None:
        stores_df, sku_df, promo = _make_dataset(n_days=56, include_recent_promo=True)
        res = forecast_demand(stores_df, sku_df, promo, horizon_days=10)
        moq_by_sku = {s["sku_id"]: int(s["min_order_qty"]) for s in sku_df}
        for r in res["forecasts"]:
            moq = moq_by_sku[r["sku_id"]]
            self.assertEqual(
                r["recommended_order"] % moq,
                0,
                f"recommended_order={r['recommended_order']} not a multiple of min_order_qty={moq}",
            )
        lip_promo = [r["predicted_demand"] for r in res["forecasts"] if r["sku_id"] == "SKU-LIPSTICK-01" and r["is_promo"]]
        lip_reg = [r["predicted_demand"] for r in res["forecasts"] if r["sku_id"] == "SKU-LIPSTICK-01" and not r["is_promo"]]
        self.assertTrue(lip_promo and lip_reg)
        self.assertGreater(
            sum(lip_promo) / len(lip_promo),
            (sum(lip_reg) / len(lip_reg)) * 1.1,
            "Future promo days must reflect promo uplift above regular demand",
        )

    def test_input_not_mutated_and_deterministic(self) -> None:
        stores_df, sku_df, promo = _make_dataset(n_days=42)
        snap_stores = copy.deepcopy(stores_df)
        snap_sku = copy.deepcopy(sku_df)
        snap_promo = copy.deepcopy(promo)
        res1 = forecast_demand(stores_df, sku_df, promo, horizon_days=7)
        res2 = forecast_demand(stores_df, sku_df, promo, horizon_days=7)
        self.assertEqual(stores_df, snap_stores, "stores_df was mutated in place")
        self.assertEqual(sku_df, snap_sku, "sku_df was mutated in place")
        self.assertEqual(promo, snap_promo, "promo_calendar was mutated in place")
        self.assertEqual(res1["forecasts"], res2["forecasts"], "Forecasts must be deterministic across calls")


if __name__ == "__main__":
    unittest.main()
