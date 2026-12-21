"""The due-date code (13.6): an invoice's date plus the days its terms give. The twin of src/extract/due-date.ts.

It raises on terms it does not know, so "Net 30 days" or "other" never becomes a date. It does not check a
total: nothing here would refuse a wrong amount. That is why Lab 25's gates come first.

TODO(editor): this file's name and place are proposals. Lab 25's page says "the due-date code" and names no file.
"""
from __future__ import annotations

from datetime import date, timedelta

TERM_DAYS: dict[str, int] = {"Due on receipt": 0, "Net 15": 15, "Net 30": 30, "Net 45": 45, "Net 60": 60}


def due_date(invoice_date: str, terms: str) -> str:
    """The due date, YYYY-MM-DD, of an invoice dated `invoice_date` (YYYY-MM-DD) on `terms`."""
    if terms not in TERM_DAYS:
        raise ValueError(f"Unknown terms: {terms!r}")
    return (date.fromisoformat(invoice_date) + timedelta(days=TERM_DAYS[terms])).isoformat()
