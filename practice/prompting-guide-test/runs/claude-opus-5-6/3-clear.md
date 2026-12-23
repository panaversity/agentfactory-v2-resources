The $4,200 is not a duplicate invoice. It comes from Quarry Stone's $2,100 credit note, QS-20-CR, which was added to the payment list instead of subtracted. Correcting its sign makes the list match the ledger exactly.

**The two explanations, tested by supplier**

| Supplier | Payment list as summed | Ledger | Difference |
|---|---:|---:|---:|
| Northside Glass | 3,180.00 | 3,180.00 | 0.00 |
| Orchard Supply | 8,400.00 | 8,400.00 | 0.00 |
| Pinecrest Tools | 1,964.30 | 1,964.30 | 0.00 |
| Quarry Stone | 7,175.00 | 2,975.00 | **4,200.00** |
| Riverbend Foods | 2,847.65 | 2,847.65 | 0.00 |
| Summit Printing | 1,145.25 | 1,145.25 | 0.00 |
| **Total** | **24,712.20** | **20,512.20** | **4,200.00** |

- **Duplicate invoice: ruled out as the cause.** Orchard Supply's OS-77 and OS-81 are both for $4,200, so they look suspicious. But they have different numbers, and the ledger shows $8,400 owed, which is both invoices. Removing one would make the totals match, but it would underpay Orchard by $4,200 and still overpay Quarry Stone by $4,200.
- **Credit note added instead of subtracted: proven.** The whole difference is at Quarry Stone. A $2,100 credit with the wrong sign causes an error of twice its value, which is $4,200.

**The sum that proves it**

- As listed: 5,075.00 + 2,100.00 = 7,175.00
- Corrected: 5,075.00 − 2,100.00 = **2,975.00**, which matches the ledger
- Full list: 24,712.20 − (2 × 2,100.00) = **20,512.20**, which matches the ledger total

**The fix**

Change this one row in `payment-list.csv` and leave everything else as it is:

```
Before: Quarry Stone,QS-20-CR,credit note,2100.00
After:  Quarry Stone,QS-20-CR,credit note,-2100.00
```

I only have the pasted text, so you'll need to make this change in your file. If your payment system expects credit notes as positive numbers and subtracts them itself, leave the row alone and correct the total's formula instead.

**What this doesn't prove:** the ledger could contain the same mistake as the list. If you still have doubts about OS-77 and OS-81, compare the two original invoices before paying. That would be a separate problem from this $4,200.
