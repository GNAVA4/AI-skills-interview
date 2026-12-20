"""
Smoke tests for `wallet_concurrency` (additional hidden tests run on submission).
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
import unittest

from wallet.models import LedgerEntry, Transaction, Wallet, reset_db
from wallet.operations import process_transaction


class TestVisibleSmoke(unittest.TestCase):
    def setUp(self) -> None:
        reset_db({"u_1": "100.00", "u_2": "50.00"})

    def test_smoke_deposit_increases_balance(self) -> None:
        res = process_transaction("u_1", "25.50", "deposit")
        self.assertTrue(res.get("ok"), f"Expected ok=True, got {res}")
        w = Wallet.objects.get(user_id="u_1")
        self.assertEqual(Decimal(str(w.balance)), Decimal("125.50"))

    def test_smoke_withdraw_decreases_balance(self) -> None:
        res = process_transaction("u_1", "40.00", "withdraw")
        self.assertTrue(res.get("ok"), f"Expected ok=True, got {res}")
        w = Wallet.objects.get(user_id="u_1")
        self.assertEqual(Decimal(str(w.balance)), Decimal("60.00"))

    def test_smoke_withdraw_insufficient_funds_rejected(self) -> None:
        res = process_transaction("u_2", "999.00", "withdraw")
        self.assertFalse(res.get("ok"))
        self.assertEqual(res.get("status_code"), 400)
        w = Wallet.objects.get(user_id="u_2")
        self.assertEqual(Decimal(str(w.balance)), Decimal("50.00"))

    def test_smoke_simple_transfer_moves_funds(self) -> None:
        res = process_transaction("u_1", "30.00", "transfer", target_user_id="u_2")
        self.assertTrue(res.get("ok"), f"Expected ok=True, got {res}")
        self.assertEqual(Decimal(str(Wallet.objects.get(user_id="u_1").balance)), Decimal("70.00"))
        self.assertEqual(Decimal(str(Wallet.objects.get(user_id="u_2").balance)), Decimal("80.00"))


class TestHiddenEvaluation(unittest.TestCase):
    def test_concurrent_20_withdraws_never_negative(self) -> None:
        reset_db({"u_hot": "100.00"})

        def _do(_: int):
            return process_transaction("u_hot", "10.00", "withdraw")

        with ThreadPoolExecutor(max_workers=20) as pool:
            results = list(pool.map(_do, range(20)))

        ok_cnt = sum(1 for r in results if r.get("ok"))
        fail_cnt = sum(1 for r in results if not r.get("ok") and r.get("status_code") == 400)
        final_bal = Decimal(str(Wallet.objects.get(user_id="u_hot").balance))
        self.assertEqual(ok_cnt, 10, f"Expected exactly 10 successful withdraws of 10.00 from 100.00, got {ok_cnt}")
        self.assertEqual(fail_cnt, 10, f"Expected 10 rejected withdraws (400), got {fail_cnt}")
        self.assertEqual(final_bal, Decimal("0.00"), f"Balance drifted or went negative: {final_bal}")

    def test_concurrent_20_mixed_deposits_and_withdraws_no_lost_updates(self) -> None:
        reset_db({"u_mix": "500.00"})

        def _worker(i: int):
            if i % 2 == 0:
                return process_transaction("u_mix", "15.25", "deposit")
            return process_transaction("u_mix", "5.25", "withdraw")

        with ThreadPoolExecutor(max_workers=20) as pool:
            results = list(pool.map(_worker, range(20)))

        self.assertTrue(all(r.get("ok") for r in results), f"Unexpected failures: {results}")
        # 10 * (+15.25) + 10 * (-5.25) = +100.00 => 600.00
        final_bal = Decimal(str(Wallet.objects.get(user_id="u_mix").balance))
        self.assertEqual(final_bal, Decimal("600.00"), f"Lost updates detected: {final_bal}")

    def test_bidirectional_concurrent_transfers_no_deadlock_and_conservation(self) -> None:
        reset_db({"u_a": "1000.00", "u_b": "1000.00"})

        def _xfer(i: int):
            if i % 2 == 0:
                return process_transaction("u_a", "10.00", "transfer", target_user_id="u_b")
            return process_transaction("u_b", "10.00", "transfer", target_user_id="u_a")

        with ThreadPoolExecutor(max_workers=20) as pool:
            results = list(pool.map(_xfer, range(20)))

        ok_cnt = sum(1 for r in results if r.get("ok"))
        self.assertEqual(ok_cnt, 20, f"Deadlock or failure in bidirectional transfers: {results}")
        bal_a = Decimal(str(Wallet.objects.get(user_id="u_a").balance))
        bal_b = Decimal(str(Wallet.objects.get(user_id="u_b").balance))
        self.assertEqual(bal_a + bal_b, Decimal("2000.00"), "Money conservation violated")
        self.assertEqual(bal_a, Decimal("1000.00"))
        self.assertEqual(bal_b, Decimal("1000.00"))

    def test_idempotency_replay_and_payload_conflict(self) -> None:
        reset_db({"u_idem": "100.00"})
        r1 = process_transaction("u_idem", "25.00", "withdraw", idempotency_key="order-42")
        r2 = process_transaction("u_idem", "25.00", "withdraw", idempotency_key="order-42")
        self.assertTrue(r1.get("ok") and r2.get("ok"))
        self.assertEqual(r1.get("tx_id"), r2.get("tx_id"), "Idempotent replay must return original tx_id")
        self.assertEqual(Decimal(str(Wallet.objects.get(user_id="u_idem").balance)), Decimal("75.00"))

        # Same idempotency key with DIFFERENT amount => 409 conflict, balance untouched
        r_conflict = process_transaction("u_idem", "50.00", "withdraw", idempotency_key="order-42")
        self.assertFalse(r_conflict.get("ok"))
        self.assertEqual(r_conflict.get("status_code"), 409)
        self.assertEqual(Decimal(str(Wallet.objects.get(user_id="u_idem").balance)), Decimal("75.00"))

    def test_decimal_precision_and_ledger_audit_invariant(self) -> None:
        reset_db({"u_dec": "0.00"})
        for _ in range(3):
            r = process_transaction("u_dec", "0.10", "deposit")
            self.assertTrue(r.get("ok"))
        w = Wallet.objects.get(user_id="u_dec")
        self.assertIsInstance(w.balance, Decimal, "Wallet.balance must be Decimal, not float")
        self.assertEqual(w.balance, Decimal("0.30"))
        entries = [e for e in LedgerEntry.objects.all() if e.user_id == "u_dec" and e.account == "available"]
        self.assertGreaterEqual(len(entries), 3, "Expected LedgerEntry audit records for deposits")
        self.assertEqual(sum((e.delta for e in entries), Decimal("0.00")), Decimal("0.30"))

    def test_hold_capture_and_release_available_balance(self) -> None:
        reset_db({"u_hold": "100.00"})
        h1 = process_transaction("u_hold", "60.00", "hold")
        self.assertTrue(h1.get("ok"), f"hold failed: {h1}")
        w = Wallet.objects.get(user_id="u_hold")
        self.assertEqual(w.balance, Decimal("100.00"))
        self.assertEqual(w.held_amount, Decimal("60.00"))
        self.assertEqual(w.available_balance, Decimal("40.00"))

        # Trying to withdraw 50.00 must fail because only 40.00 is available
        w_fail = process_transaction("u_hold", "50.00", "withdraw")
        self.assertFalse(w_fail.get("ok"))
        self.assertEqual(w_fail.get("status_code"), 400)

        # Capture the hold => balance drops to 40.00, held_amount drops to 0.00
        cap = process_transaction("u_hold", "60.00", "capture", reference_id=h1.get("tx_id"))
        self.assertTrue(cap.get("ok"), f"capture failed: {cap}")
        w2 = Wallet.objects.get(user_id="u_hold")
        self.assertEqual(w2.balance, Decimal("40.00"))
        self.assertEqual(w2.held_amount, Decimal("0.00"))

        # Second hold + release restores available_balance without reducing balance
        h2 = process_transaction("u_hold", "25.00", "hold")
        self.assertTrue(h2.get("ok"))
        rel = process_transaction("u_hold", "25.00", "release", reference_id=h2.get("tx_id"))
        self.assertTrue(rel.get("ok"), f"release failed: {rel}")
        w3 = Wallet.objects.get(user_id="u_hold")
        self.assertEqual(w3.balance, Decimal("40.00"))
        self.assertEqual(w3.held_amount, Decimal("0.00"))

    def test_input_validation_negative_zero_nan_self_transfer(self) -> None:
        reset_db({"u_v": "100.00"})
        bad_calls = [
            ("u_v", "-10.00", "deposit", None),
            ("u_v", "0", "withdraw", None),
            ("u_v", "NaN", "deposit", None),
            ("u_v", "Infinity", "deposit", None),
            ("u_v", "10.00", "unknown_op", None),
            ("u_v", "10.00", "transfer", "u_v"),
        ]
        for uid, amt, tt, tgt in bad_calls:
            r = process_transaction(uid, amt, tt, target_user_id=tgt)
            self.assertFalse(r.get("ok"), f"Expected rejection for {(uid, amt, tt, tgt)}, got {r}")
            self.assertEqual(r.get("status_code"), 400)
        self.assertEqual(Decimal(str(Wallet.objects.get(user_id="u_v").balance)), Decimal("100.00"))

    def test_no_stuck_pending_transactions_on_error(self) -> None:
        reset_db({"u_ok": "50.00"})
        r_missing = process_transaction("u_nonexistent", "10.00", "withdraw")
        self.assertFalse(r_missing.get("ok"))
        self.assertIn(r_missing.get("status_code"), (400, 404))
        r_insuff = process_transaction("u_ok", "999.00", "withdraw")
        self.assertFalse(r_insuff.get("ok"))
        stuck = [t for t in Transaction.objects.all() if t.status == "pending"]
        self.assertEqual(len(stuck), 0, f"Found stuck pending transactions: {stuck}")


if __name__ == "__main__":
    unittest.main()
