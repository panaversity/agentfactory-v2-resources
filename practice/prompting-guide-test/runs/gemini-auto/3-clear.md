**Findings**

The overall payment list is **$2,100.00** higher than the ledger—not $4,200.00—and the cause is a **credit-note sign error** on Quarry Stone, not a duplicate invoice.

- **Duplicate invoice (Orchard Supply) — Refuted:** OS-77 ($4,200.00) and OS-81 ($4,200.00) have distinct document numbers and sum to $8,400.00, matching the ledger exactly.
- **Credit note sign error (Quarry Stone) — Proven:** QS-20 ($5,075.00) with QS-20-CR ($2,100.00) added instead of subtracted yields $7,175.00 (which is $4,200.00 above the $2,975.00 ledger balance). Subtracting it yields $2,975.00, matching the ledger.

**Supplier Reconciliation**

| Supplier | Ledger (amount_owed_usd) | Naive Payment List (CR added) | Corrected Payment List (CR subtracted) | Variance (Corrected vs. Ledger) |
|---|---|---|---|---|
| Northside Glass | $3,180.00 | $3,180.00 | $3,180.00 | $0.00 |
| Orchard Supply | $8,400.00 | $8,400.00 | $8,400.00 | $0.00 |
| Pinecrest Tools | $1,964.30 | $1,964.30 | $1,964.30 | $0.00 |
| Quarry Stone | $2,975.00 | $7,175.00 | $2,975.00 | $0.00 |
| Riverbend Foods | $2,847.65 | $2,847.65 | $2,847.65 | $0.00 |
| Summit Printing | $1,145.25 | $1,145.25 | $1,145.25 | $0.00 |
| TOTAL | $20,512.20 | $22,612.20 | $20,512.20 | $0.00 |

**Proof Sums**

Naive payment list sum (credit note added):
3180.00 + 4200.00 + 4200.00 + 1964.30 + 5075.00 + 2100.00 + 2847.65 + 730.00 + 415.25 = 22,612.20

Corrected payment list sum (credit note subtracted):
3180.00 + 4200.00 + 4200.00 + 1964.30 + 5075.00 - 2100.00 + 2847.65 + 730.00 + 415.25 = 20,512.20

Ledger total: 20,512.20 (difference: 0.00)

**Corrected payment-list.csv**

Only QS-20-CR was changed (from +2100.00 to -2100.00 in the payment calculation; no invoices were removed):

[the nine rows of payment-list.csv, with QS-20-CR changed to -2100.00]
