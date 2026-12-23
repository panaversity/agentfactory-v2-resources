The payment list is not $4,200.00 higher than the ledger. Both files reconcile to $20,512.20, and every supplier matches to the penny.

Orchard Supply does have two $4,200.00 invoices (OS-77 and OS-81), totaling $8,400.00. Deleting one without also updating ledger-by-supplier.csv would create a $4,200.00 shortfall against the ledger.

**Supplier Reconciliation**

| Supplier | Ledger (amount_owed_usd) | Payment List Net | Difference | Notes |
|---|---|---|---|---|
| Northside Glass | $3,180.00 | $3,180.00 | $0.00 | NG-301 |
| Orchard Supply | $8,400.00 | $8,400.00 | $0.00 | Two $4,200.00 invoices (OS-77, OS-81); verify before paying |
| Pinecrest Tools | $1,964.30 | $1,964.30 | $0.00 | PT-1150 |
| Quarry Stone | $2,975.00 | $2,975.00 | $0.00 | QS-20 ($5,075.00) less QS-20-CR ($2,100.00) |
| Riverbend Foods | $2,847.65 | $2,847.65 | $0.00 | RF-618 |
| Summit Printing | $1,145.25 | $1,145.25 | $0.00 | SP-9 ($730.00) + SP-12 ($415.25) |
| TOTAL | $20,512.20 | $20,512.20 | $0.00 | Reconciled |

**Corrected / Unchanged payment-list.csv**

No row was removed because removing OS-77 or OS-81 breaks the ledger tie-out:

[the nine rows of payment-list.csv, unchanged, with QS-20-CR still listed as 2100.00]

**Recommended Action**

Confirm with Orchard Supply whether OS-77 and OS-81 are two legitimate billings.

If one is a duplicate: Remove that invoice from payment-list.csv and reduce Orchard Supply in ledger-by-supplier.csv from 8400.00 to 4200.00 (new total: 16312.20).

If the ledger is wrong by $4,200.00 in the other direction (e.g., an unrecorded credit note or prior payment): Leave payment-list.csv as-is and adjust the ledger after reviewing source documents.

How would you like to proceed?
- Remove OS-81 and adjust ledger to $16,312.20
- Draft an audit check for Orchard Supply invoices
