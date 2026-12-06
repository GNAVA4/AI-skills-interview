import copy
import unittest
from orders.dedupe import deduplicate_orders


class TestDeduplicateOrders(unittest.TestCase):
    def test_empty_list(self):
        self.assertEqual(deduplicate_orders([]), [])

    def test_single_order(self):
        items = [{"order_id": "1", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:10Z"}]
        self.assertEqual(deduplicate_orders(items), items)

    def test_exact_duplicate_removed(self):
        items = [
            {"order_id": "1", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:10Z"},
            {"order_id": "2", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:10Z"},
        ]
        res = deduplicate_orders(items)
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0]["order_id"], "1")

    def test_same_minute_different_seconds(self):
        items = [
            {"order_id": "1", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:10Z"},
            {"order_id": "2", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:55Z"},
        ]
        res = deduplicate_orders(items)
        self.assertEqual(len(res), 1, "Заказы в 12:04:10 и 12:04:55 должны считаться дубликатами (одна минута)")
        self.assertEqual(res[0]["order_id"], "1")

    def test_same_minute_five_duplicates(self):
        items = [
            {"order_id": str(i), "user_id": 7, "sku": "X", "created_at": f"2026-10-15T09:15:{10 + i * 7:02d}Z"}
            for i in range(5)
        ]
        res = deduplicate_orders(items)
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0]["order_id"], "0")

    def test_different_minutes_kept(self):
        items = [
            {"order_id": "1", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:10Z"},
            {"order_id": "2", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:05:10Z"},
        ]
        self.assertEqual(len(deduplicate_orders(items)), 2)

    def test_minute_boundary_59_to_00(self):
        items = [
            {"order_id": "1", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:59Z"},
            {"order_id": "2", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:05:00Z"},
            {"order_id": "3", "user_id": 10, "sku": "A", "created_at": "2026-10-15T12:04:01Z"},
        ]
        res = deduplicate_orders(items)
        self.assertEqual([o["order_id"] for o in res], ["1", "2"])

    def test_preserves_first_order_payload(self):
        items = [
            {"order_id": "first", "user_id": 5, "sku": "B", "created_at": "2026-10-15T10:00:05Z", "amount": 500},
            {"order_id": "dup", "user_id": 5, "sku": "B", "created_at": "2026-10-15T10:00:48Z", "amount": 999},
        ]
        res = deduplicate_orders(items)
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0]["order_id"], "first")
        self.assertEqual(res[0]["amount"], 500)

    def test_preserves_original_ordering(self):
        items = [
            {"order_id": "1", "user_id": 2, "sku": "Z", "created_at": "2026-10-15T12:00:01Z"},
            {"order_id": "2", "user_id": 1, "sku": "A", "created_at": "2026-10-15T12:00:02Z"},
            {"order_id": "3", "user_id": 2, "sku": "Z", "created_at": "2026-10-15T12:00:45Z"},
            {"order_id": "4", "user_id": 3, "sku": "M", "created_at": "2026-10-15T12:00:50Z"},
        ]
        res = deduplicate_orders(items)
        self.assertEqual([o["order_id"] for o in res], ["1", "2", "4"])

    def test_different_users_same_sku(self):
        items = [
            {"order_id": "1", "user_id": 1, "sku": "A", "created_at": "2026-10-15T12:04:10Z"},
            {"order_id": "2", "user_id": 2, "sku": "A", "created_at": "2026-10-15T12:04:15Z"},
        ]
        self.assertEqual(len(deduplicate_orders(items)), 2)

    def test_api_does_not_mutate_input(self):
        items = [
            {"order_id": "1", "user_id": 1, "sku": "A", "created_at": "2026-10-15T12:04:10Z"},
            {"order_id": "2", "user_id": 1, "sku": "A", "created_at": "2026-10-15T12:04:40Z"},
        ]
        snapshot = copy.deepcopy(items)
        res = deduplicate_orders(items)
        self.assertEqual(items, snapshot)
        self.assertIsNot(res, items)

    def test_large_batch_10k_orders(self):
        items = [
            {"order_id": str(i), "user_id": i % 500, "sku": f"SKU-{i % 10}", "created_at": f"2026-10-15T12:04:{i % 60:02d}Z"}
            for i in range(10000)
        ]
        res = deduplicate_orders(items)
        self.assertEqual(len(res), 500)


if __name__ == "__main__":
    unittest.main()
