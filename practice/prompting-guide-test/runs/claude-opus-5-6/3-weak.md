The $4,200 gap comes from a credit note being added instead of subtracted, not from a duplicate invoice. I've corrected that line below, and the list now matches the ledger. **Don't remove either Orchard Supply invoice.**

**What went wrong**
- Quarry Stone's credit note, QS-20-CR, is listed as +2,100.00. It should reduce what you owe, so the total is too high by twice that amount: 2 × $2,100 = $4,200.
- Quarry Stone should be 5,075.00 − 2,100.00 = 2,975.00, which is exactly what the ledger shows.

**Why it looks like a duplicate**
- Orchard Supply has two invoices for $4,200.00 each, the same amount as the gap. But they have different numbers (OS-77 and OS-81), and the ledger shows $8,400.00 owed, which is both of them.
- Deleting one would make the totals match, but you would underpay Orchard Supply by $4,200 and overpay Quarry Stone by $4,200.

**Corrected payment-list.csv** (only the QS-20-CR amount has changed)

```csv
supplier,document,type,amount_usd
Northside Glass,NG-301,invoice,3180.00
Orchard Supply,OS-77,invoice,4200.00
Orchard Supply,OS-81,invoice,4200.00
Pinecrest Tools,PT-1150,invoice,1964.30
Quarry Stone,QS-20,invoice,5075.00
Quarry Stone,QS-20-CR,credit note,-2100.00
Riverbend Foods,RF-618,invoice,2847.65
Summit Printing,SP-9,invoice,730.00
Summit Printing,SP-12,invoice,415.25
```

The total was $24,712.20 and is now $20,512.20. That equals the ledger total, and every supplier's balance matches too.

**Before you pay:** check how your payment system handles credit notes. If it expects a positive amount and subtracts it based on the `type` column, keep the original file and correct the total calculation instead. Otherwise, use the version above.

If someone has a specific reason to think OS-81 repeats OS-77, compare the two invoices themselves. These files can't rule that out, but it would be a separate error in both the ledger and the payment list, and it wouldn't explain this gap.
