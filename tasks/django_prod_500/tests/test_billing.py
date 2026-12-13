import sqlite3
import unittest

from billing.views import get_invoice_summary


class PgCompatConnection:
    """Thin DB-API wrapper so both `?` (sqlite3) and `%s` (Django/psycopg2) placeholders work."""

    def __init__(self, raw_conn: sqlite3.Connection):
        self._conn = raw_conn
        self.closed = False

    def execute(self, sql: str, params=()):
        q = str(sql)
        if params is not None and len(params) > 0 and "%s" in q and "?" not in q:
            q = q.replace("%s", "?")
        return self._conn.execute(q, params)

    def close(self):
        self.closed = True
        self._conn.close()

    def __getattr__(self, name):
        return getattr(self._conn, name)


def _make_db(with_status_reason: bool = False) -> PgCompatConnection:
    raw = sqlite3.connect(":memory:")
    extra_col = ", status_reason TEXT" if with_status_reason else ""
    raw.execute(
        f"""
        CREATE TABLE billing_invoice (
            id INTEGER PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            status TEXT NOT NULL,
            is_archived INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
            {extra_col}
        )
        """
    )

    rows = [
        (1, "acme", 15000, "paid", 0, "2026-12-10T10:00:00Z", "settled"),
        (2, "acme", 25050, "paid", 0, "2026-12-11T11:00:00Z", "settled"),
        (3, "acme", 10000, "pending", 0, "2026-12-12T09:00:00Z", "awaiting_3ds"),
        (4, "acme", 5000, "failed", 1, "2026-12-01T08:00:00Z", "card_expired"),
        (5, "acme", 7500, "paid", 0, "2026-12-12T12:00:00Z", "settled"),
        (6, "acme", 3000, "paid", 0, "2026-12-12T13:00:00Z", "settled"),
        (7, "acme", 4500, "paid", 0, "2026-12-13T07:00:00Z", "settled"),
        (8, "globex", 99900, "paid", 0, "2026-12-13T08:00:00Z", "enterprise"),
        (9, "globex", 12000, "pending", 0, "2026-12-13T08:10:00Z", "manual_review"),
        (10, "O'Reilly", 4200, "paid", 0, "2026-12-12T16:00:00Z", "settled"),
    ]
    if with_status_reason:
        raw.executemany(
            "INSERT INTO billing_invoice (id, tenant_id, amount_cents, status, is_archived, created_at, status_reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
            rows,
        )
    else:
        raw.executemany(
            "INSERT INTO billing_invoice (id, tenant_id, amount_cents, status, is_archived, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            [r[:6] for r in rows],
        )
    raw.commit()
    return PgCompatConnection(raw)


class TestVisibleSmoke(unittest.TestCase):
    def test_prod_schema_missing_column_no_500(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="acme")
        self.assertEqual(res["status_code"], 200)
        self.assertEqual(res["tenant_id"], "acme")
        self.assertEqual(res["invoice_count"], 6)

    def test_summary_contract_on_migrated_db(self):
        conn = _make_db(with_status_reason=True)
        res = get_invoice_summary(conn, tenant_id="acme")
        self.assertEqual(res["status_code"], 200)
        self.assertIn("total_amount", res)
        self.assertIn("average_amount", res)
        self.assertIn("by_status", res)
        self.assertIn("recent_invoices", res)

    def test_returns_dict_and_keeps_connection_open(self):
        conn = _make_db(with_status_reason=True)
        res = get_invoice_summary(conn, tenant_id="acme")
        self.assertIsInstance(res, dict)
        self.assertFalse(conn.closed)


class TestHiddenEvaluation(unittest.TestCase):
    def test_prod_without_migration_returns_accurate_totals_and_none_reason(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="acme")
        self.assertEqual(res["invoice_count"], 6)
        self.assertEqual(res["total_amount"], 650.5)
        self.assertEqual(res["average_amount"], 108.42)
        self.assertEqual(res["by_status"], {"paid": 5, "pending": 1})
        self.assertTrue(all(item["status_reason"] is None for item in res["recent_invoices"]))

    def test_migrated_db_returns_actual_status_reason(self):
        conn = _make_db(with_status_reason=True)
        res = get_invoice_summary(conn, tenant_id="acme", status="pending")
        self.assertEqual(res["invoice_count"], 1)
        self.assertEqual(res["recent_invoices"][0]["status_reason"], "awaiting_3ds")

    def test_tenant_isolation_with_status_and_archived_filter(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="acme", status="paid", include_archived=False)
        self.assertEqual(res["invoice_count"], 5)
        self.assertEqual(res["total_amount"], 550.5)
        self.assertEqual(res["by_status"], {"paid": 5})

    def test_include_archived_true_vs_false(self):
        conn = _make_db(with_status_reason=False)
        without_arch = get_invoice_summary(conn, tenant_id="acme", include_archived=False)
        with_arch = get_invoice_summary(conn, tenant_id="acme", include_archived=True)
        self.assertEqual(without_arch["invoice_count"], 6)
        self.assertEqual(with_arch["invoice_count"], 7)
        self.assertEqual(with_arch["total_amount"], 700.5)

    def test_sql_injection_in_tenant_id_blocked(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="' OR '1'='1")
        self.assertEqual(res["status_code"], 200)
        self.assertEqual(res["invoice_count"], 0)
        self.assertEqual(res["total_amount"], 0.0)
        self.assertEqual(res["recent_invoices"], [])

    def test_sql_injection_in_status_blocked(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="acme", status="paid' OR '1'='1")
        self.assertEqual(res["status_code"], 200)
        self.assertEqual(res["invoice_count"], 0)
        self.assertEqual(res["total_amount"], 0.0)

    def test_tenant_name_with_apostrophe_no_500(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="O'Reilly")
        self.assertEqual(res["status_code"], 200)
        self.assertEqual(res["invoice_count"], 1)
        self.assertEqual(res["total_amount"], 42.0)

    def test_empty_tenant_no_null_or_zero_division_500(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="brand_new_tenant")
        self.assertEqual(res["status_code"], 200)
        self.assertEqual(res["invoice_count"], 0)
        self.assertEqual(res["total_amount"], 0.0)
        self.assertEqual(res["average_amount"], 0.0)
        self.assertEqual(res["by_status"], {})
        self.assertEqual(res["recent_invoices"], [])

    def test_invalid_empty_tenant_id_returns_400(self):
        conn = _make_db(with_status_reason=False)
        for bad in ("", "   ", None):
            res = get_invoice_summary(conn, tenant_id=bad)  # type: ignore[arg-type]
            self.assertEqual(res["status_code"], 400)
            self.assertIn("error", res)

    def test_recent_invoices_ordered_desc_and_capped_at_5(self):
        conn = _make_db(with_status_reason=False)
        res = get_invoice_summary(conn, tenant_id="acme")
        ids = [item["id"] for item in res["recent_invoices"]]
        self.assertEqual(ids, [7, 6, 5, 3, 2])
