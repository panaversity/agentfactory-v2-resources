# A new invoice: INV-8340

Midwest Packaging Co. (V001, Net 30) sent `INV-8340.txt` on Friday, April 16, 2027, in a new layout.
This morning, Monday, April 19, 2027, the 7:10 run read it, and the check in code refused the answer.

These are Ana Morales's files. An agent never edits them.

| File | Holds |
| --- | --- |
| `INV-8340.txt` | The invoice's text, as the portal's code received it |
| this file | Ana's values for it, for you to type into the golden set in Lab 25, Task 3 |

## Ana's values

Add one case to `data/golden/cases.yaml`, an extraction that reads `INV-8340`, and one row to
`data/golden/labels.csv`, with these values. They are owned files: the agent shows you the change and
waits, and you type it.

| Field | Ana's value |
| --- | --- |
| `number` | `INV-8340` |
| `vendorId` | `V001` |
| `invoiceDate` | `2027-04-16` |
| `terms` | `Net 30` |
| `poNumber` | (empty: the invoice names no purchase order) |
| `subtotalCents` | `248000` |
| `taxCents` | `18600` |
| `amountCents` | `266600` |

The invoice prints its terms as "Net 30 days". Ana's value is `Net 30`, one of Brightline's five terms.
The subtotal is $2,480.00, the tax is $186.00 and the total is $2,666.00.

## What is proposed, and not yet agreed

TODO(editor): the book's pages fix the invoice's number, its vendor, the vendor's terms and the printed
words "Net 30 days". Everything else here was drafted when the kit was built (the facts file, O25.1):

- The invoice's date, 2027-04-16, the day Midwest sent it.
- Its amounts. The tax is 7.5% of the subtotal, the rate Lab 24's invoices use.
- That it names no purchase order. So `poNumber` is null, the value checks pass it, and no row is added to
  `data/purchase-orders.csv`.
- Its layout.
