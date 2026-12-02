"""The fields an invoice's text is read into (Lab 24): 14.5's invoice schema, in Python.

The JSON keeps 14.5's names (number, vendorId, invoiceDate, terms, amountCents), so both languages check the
same reply. Lab 24, Task 2 added three fields: poNumber, subtotalCents and taxCents. The schema checks shape
only: it does not check that the subtotal and the tax add up to the total. Lab 25 adds that check.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

Terms = Literal["Net 15", "Net 30", "Net 45", "Net 60", "Due on receipt"]
TERMS: tuple[str, ...] = ("Net 15", "Net 30", "Net 45", "Net 60", "Due on receipt")
FIELD_NAMES: tuple[str, ...] = ("number", "vendorId", "invoiceDate", "terms", "poNumber", "subtotalCents", "taxCents", "amountCents")


class InvoiceFields(BaseModel):
    """One invoice, as read from its text. Unknown keys and loose types are refused."""

    model_config = ConfigDict(extra="forbid", strict=True, populate_by_name=True)

    # a pattern: INV-, then digits, and nothing else
    number: str = Field(pattern=r"^INV-\d+$")
    # a pattern: V, then three digits
    vendor_id: str = Field(alias="vendorId", pattern=r"^V\d{3}$")
    # a real date, written YYYY-MM-DD
    invoice_date: str = Field(alias="invoiceDate", pattern=r"^\d{4}-\d{2}-\d{2}$")
    # one of a fixed set
    terms: Terms
    # a pattern, or empty: an invoice may name no purchase order
    po_number: str | None = Field(alias="poNumber", pattern=r"^PO-\d+$")
    # whole numbers, zero or more
    subtotal_cents: int = Field(alias="subtotalCents", ge=0)
    tax_cents: int = Field(alias="taxCents", ge=0)
    amount_cents: int = Field(alias="amountCents", ge=0)


def field_problems(value: Any) -> list[str]:
    """The schema's problems as plain sentences. An empty list means the value passed."""
    try:
        fields = InvoiceFields.model_validate(value)
    except ValidationError as error:
        return [f"{'.'.join(str(p) for p in e['loc']) or 'the reply'} {e['msg']}" for e in error.errors()]
    try:
        date.fromisoformat(fields.invoice_date)
    except ValueError:
        return ["invoiceDate must be a real date, YYYY-MM-DD"]
    return []
