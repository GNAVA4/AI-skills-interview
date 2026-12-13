"""Database introspection helper for billing_invoice."""

import re

_SAFE_IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def get_table_columns(conn, table_name: str) -> set[str]:
    """Return existing column names for a table (works across prod/migrated schemas)."""
    if not _SAFE_IDENT_RE.match(str(table_name or "")):
        raise ValueError(f"Unsafe table name: {table_name!r}")
    rows = conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    return {row[1] for row in rows}
