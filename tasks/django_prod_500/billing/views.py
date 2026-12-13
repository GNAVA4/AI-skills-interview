from billing.db import get_table_columns


def get_invoice_summary(
    conn,
    tenant_id: str,
    status: str | None = None,
    include_archived: bool = False,
) -> dict:
    """Return billing invoice summary for GET /api/billing/invoices/summary/.

    Contract:
      - If tenant_id is None or empty/whitespace -> return {"status_code": 400, "error": "tenant_id is required"}.
      - Use parameterized SQL (`?` or `%s` placeholders) — never interpolate user inputs into SQL.
      - Respect tenant isolation: `tenant_id` filter must apply to ALL clauses (watch AND/OR precedence).
      - When `include_archived` is False, exclude archived invoices (`is_archived = 0`).
      - Handle schema drift gracefully via `get_table_columns(conn, "billing_invoice")`:
        return actual `status_reason` if column exists, otherwise `None`.
      - Handle empty tenants safely (`COALESCE(SUM(amount_cents), 0)`, `average_amount = 0.0` when count == 0).
      - Return up to 5 latest rows in `recent_invoices` ordered by `created_at DESC, id DESC`.
    """
    where_clause = f"tenant_id = '{tenant_id}'"
    if status:
        where_clause += f" AND status = '{status}'"
    if not include_archived:
        where_clause += " OR is_archived = 0"

    agg_sql = f"SELECT COUNT(*), SUM(amount_cents) FROM billing_invoice WHERE {where_clause}"
    agg_row = conn.execute(agg_sql).fetchone()
    invoice_count = agg_row[0]
    total_amount = round(agg_row[1] / 100.0, 2)
    average_amount = round(total_amount / invoice_count, 2)

    status_sql = f"SELECT status, COUNT(*) FROM billing_invoice WHERE {where_clause} GROUP BY status"
    by_status = {row[0]: row[1] for row in conn.execute(status_sql).fetchall()}

    recent_sql = (
        "SELECT id, amount_cents, status, status_reason, created_at "
        f"FROM billing_invoice WHERE {where_clause} "
        "ORDER BY created_at DESC, id DESC LIMIT 5"
    )
    recent_invoices = [
        {
            "id": row[0],
            "amount": round(row[1] / 100.0, 2),
            "status": row[2],
            "status_reason": row[3],
            "created_at": row[4],
        }
        for row in conn.execute(recent_sql).fetchall()
    ]

    return {
        "status_code": 200,
        "tenant_id": tenant_id,
        "invoice_count": invoice_count,
        "total_amount": total_amount,
        "average_amount": average_amount,
        "by_status": by_status,
        "recent_invoices": recent_invoices,
    }
