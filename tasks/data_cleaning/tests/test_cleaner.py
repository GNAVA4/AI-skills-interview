"""
Smoke test suite for analytics/cleaner.py (additional hidden checks run on submission).
"""

import copy
import unittest

from analytics.cleaner import clean_transactions


class TestVisibleSmoke(unittest.TestCase):
    """Visible smoke tests verifying basic API contract only."""

    def test_returns_expected_top_level_contract(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "SMB", "amount": 100.0, "currency": "USD", "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": "SMB", "amount": 200.0, "currency": "USD", "tx_date": "2026-10-02"},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertIn("cleaned_rows", res)
        self.assertIn("dq_report", res)
        self.assertIn("segment_stats", res)
        for k in ("rows_in", "rows_out", "dropped_total", "dropped_by_reason"):
            self.assertIn(k, res["dq_report"])

    def test_happy_path_clean_rows_and_segment_stats(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "Retail", "amount": 100, "currency": "USD", "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": "retail", "amount": 200, "currency": "USD", "tx_date": "2026-10-02"},
            {"tx_id": "t3", "user_id": "u3", "segment": "Retail", "amount": 300, "currency": "USD", "tx_date": "2026-10-03"},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertEqual(res["dq_report"]["rows_in"], 3)
        self.assertEqual(res["dq_report"]["rows_out"], 3)
        self.assertEqual(res["dq_report"]["dropped_total"], 0)
        stats = res["segment_stats"]["retail"]
        self.assertEqual(stats["count"], 3)
        self.assertAlmostEqual(stats["revenue"], 600.0, places=2)
        self.assertAlmostEqual(stats["mean"], 200.0, places=2)
        self.assertAlmostEqual(stats["median"], 200.0, places=2)

    def test_empty_input_safe(self):
        res = clean_transactions([], as_of_date="2026-10-15")
        self.assertEqual(res["cleaned_rows"], [])
        self.assertEqual(res["dq_report"]["rows_in"], 0)
        self.assertEqual(res["dq_report"]["rows_out"], 0)
        self.assertEqual(res["segment_stats"], {})


class TestHiddenEvaluation(unittest.TestCase):
    """Hidden evaluation tests run on submission to test real data quality rigor."""

    def test_parses_dirty_amount_formats(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "pro", "amount": "1 250,50", "currency": "RUB", "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": "pro", "amount": "$99.90", "currency": "USD", "tx_date": "2026-10-02"},
            {"tx_id": "t3", "user_id": "u3", "segment": "pro", "amount": "200\u00a0RUB", "currency": "RUB", "tx_date": "2026-10-03"},
            {"tx_id": "t4", "user_id": "u4", "segment": "pro", "amount": "N/A", "currency": "USD", "tx_date": "2026-10-04"},
            {"tx_id": "t5", "user_id": "u5", "segment": "pro", "amount": None, "currency": "USD", "tx_date": "2026-10-05"},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        amounts = [r["amount"] for r in res["cleaned_rows"]]
        self.assertEqual(amounts, [1250.5, 99.9, 200.0])
        self.assertEqual(res["dq_report"]["dropped_by_reason"].get("invalid_amount"), 2)

    def test_rejects_non_positive_amounts(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "b2b", "amount": 0, "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": "b2b", "amount": "-50.0", "tx_date": "2026-10-02"},
            {"tx_id": "t3", "user_id": "u3", "segment": "b2b", "amount": 150.0, "tx_date": "2026-10-03"},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertEqual(res["dq_report"]["rows_out"], 1)
        self.assertEqual(res["dq_report"]["dropped_by_reason"].get("non_positive_amount"), 2)

    def test_rejects_invalid_and_future_dates(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "a", "amount": 100, "tx_date": "2026-10-15"},  # exact boundary OK
            {"tx_id": "t2", "user_id": "u2", "segment": "a", "amount": 100, "tx_date": "2026-10-16"},  # future
            {"tx_id": "t3", "user_id": "u3", "segment": "a", "amount": 100, "tx_date": "2026-02-30"},  # impossible calendar date
            {"tx_id": "t4", "user_id": "u4", "segment": "a", "amount": 100, "tx_date": None},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertEqual(res["dq_report"]["rows_out"], 1)
        self.assertEqual(res["dq_report"]["dropped_by_reason"].get("future_date"), 1)
        self.assertEqual(res["dq_report"]["dropped_by_reason"].get("invalid_date"), 2)

    def test_deduplicates_by_tx_id_keeping_first_valid(self):
        rows = [
            {"tx_id": "dup1", "user_id": "u1", "segment": "smb", "amount": "bad", "tx_date": "2026-10-01"},  # invalid, shouldn't block valid dup1
            {"tx_id": "dup1", "user_id": "u1", "segment": "smb", "amount": 120.0, "tx_date": "2026-10-01"},  # first valid -> keep
            {"tx_id": "dup1", "user_id": "u1", "segment": "smb", "amount": 999.0, "tx_date": "2026-10-01"},  # duplicate -> drop
            {"tx_id": "", "user_id": "u2", "segment": "smb", "amount": 50.0, "tx_date": "2026-10-02"},       # missing tx_id
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertEqual(len(res["cleaned_rows"]), 1)
        self.assertAlmostEqual(res["cleaned_rows"][0]["amount"], 120.0, places=2)
        self.assertEqual(res["dq_report"]["dropped_by_reason"].get("duplicate_tx_id"), 1)
        self.assertEqual(res["dq_report"]["dropped_by_reason"].get("invalid_tx_id"), 1)

    def test_filters_iqr_upper_outliers(self):
        rows = [
            {"tx_id": f"t{i}", "user_id": f"u{i}", "segment": "smb", "amount": val, "tx_date": "2026-10-01"}
            for i, val in enumerate([100, 110, 120, 130, 140, 150, 160, 50000], start=1)
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertEqual(res["dq_report"]["rows_out"], 7)
        self.assertEqual(res["dq_report"]["dropped_by_reason"].get("outlier"), 1)
        self.assertTrue(all(r["amount"] < 1000 for r in res["cleaned_rows"]))

    def test_normalizes_segment_and_missing_to_unknown(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "  Enterprise  ", "amount": 500, "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": None, "amount": 100, "tx_date": "2026-10-02"},
            {"tx_id": "t3", "user_id": "u3", "segment": "   ", "amount": 200, "tx_date": "2026-10-03"},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertIn("enterprise", res["segment_stats"])
        self.assertIn("unknown", res["segment_stats"])
        self.assertEqual(res["segment_stats"]["unknown"]["count"], 2)

    def test_row_conservation_invariant_always_holds(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "a", "amount": 100, "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": "a", "amount": 110, "tx_date": "2026-10-02"},
            {"tx_id": "t3", "user_id": "u3", "segment": "a", "amount": 120, "tx_date": "2026-10-03"},
            {"tx_id": "t4", "user_id": "u4", "segment": "a", "amount": 130, "tx_date": "2026-10-04"},
            {"tx_id": "t5", "user_id": "u5", "segment": "a", "amount": 99999, "tx_date": "2026-10-05"},
            {"tx_id": "t1", "user_id": "u1", "segment": "a", "amount": 100, "tx_date": "2026-10-01"},
            {"tx_id": "t6", "user_id": "u6", "segment": "a", "amount": -10, "tx_date": "2026-10-05"},
            {"tx_id": "t7", "user_id": "u7", "segment": "a", "amount": "oops", "tx_date": "2026-10-05"},
            {"tx_id": "t8", "user_id": "u8", "segment": "a", "amount": 100, "tx_date": "2027-01-01"},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        dq = res["dq_report"]
        self.assertEqual(dq["rows_in"], len(rows))
        self.assertEqual(dq["dropped_total"], sum(dq["dropped_by_reason"].values()))
        self.assertEqual(dq["rows_in"], dq["rows_out"] + dq["dropped_total"])

    def test_all_rows_invalid_returns_clean_empty_stats(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "a", "amount": "N/A", "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": "a", "amount": -5, "tx_date": "2026-10-01"},
            {"tx_id": "t3", "user_id": "u3", "segment": "a", "amount": 50, "tx_date": "bad-date"},
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        self.assertEqual(res["cleaned_rows"], [])
        self.assertEqual(res["dq_report"]["rows_out"], 0)
        self.assertEqual(res["dq_report"]["dropped_total"], 3)
        self.assertEqual(res["segment_stats"], {})

    def test_p95_and_median_accuracy(self):
        # 20 values: 10, 20, ..., 200 -> median = 105.0, p95 in [190.0, 200.0]
        rows = [
            {"tx_id": f"t{i}", "user_id": f"u{i}", "segment": "core", "amount": float(i * 10), "tx_date": "2026-10-01"}
            for i in range(1, 21)
        ]
        res = clean_transactions(rows, as_of_date="2026-10-15")
        st = res["segment_stats"]["core"]
        self.assertEqual(st["count"], 20)
        self.assertAlmostEqual(st["median"], 105.0, places=2)
        self.assertGreaterEqual(st["p95"], 190.0)
        self.assertLessEqual(st["p95"], 200.0)

    def test_does_not_mutate_input_rows(self):
        rows = [
            {"tx_id": "t1", "user_id": "u1", "segment": "  SMB ", "amount": "1 200,50", "tx_date": "2026-10-01"},
            {"tx_id": "t2", "user_id": "u2", "segment": None, "amount": "$50.00", "tx_date": "2026-10-02"},
        ]
        snap = copy.deepcopy(rows)
        clean_transactions(rows, as_of_date="2026-10-15")
        self.assertEqual(rows, snap)


if __name__ == "__main__":
    unittest.main()
