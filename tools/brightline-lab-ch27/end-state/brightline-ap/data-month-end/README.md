# Brightline's AP data on Friday, April 30, 2027

The month-end review reads this folder, and nothing else in the lab does. `data/` stays as it was on
Monday, April 5, 2027, so the tests of Labs 21 to 25 still count 16 open invoices and $46,715.13.

`npm run connector:month-end` serves this folder on `http://127.0.0.1:8761/mcp`, with the same four tools.
These are Brightline's files. An agent never edits them.

| File | Holds |
| --- | --- |
| `invoices.csv` | 20 open invoices, $58,926.13 in all, and the two paid ones |
| `purchase-orders.csv` | The purchase orders of `data/`, and three more |
| `vendors.csv`, `vendor-banking.csv`, `settings.csv` | The same as in `data/` |
| `vendor-notes.csv` | The AP team's notes on each vendor, now long: the sentence `data/` has, then the team's dated log |

## What is proposed, and not yet agreed

TODO(editor): the book fixes the day, Dave's request, the $1.00 budget and "about 60 turns at three calls an
invoice". Everything below was drafted when the kit was built (the facts file, O26.1 and O26.2).

- **Which invoices are open.** None of the 16 invoices open on April 5 has been paid. INV-8340, from Lab 25,
  is open, due on 2027-05-16. Three more arrived:

| Invoice | Vendor | Dated | Amount | Purchase order |
| --- | --- | --- | --- | --- |
| INV-8341 | V003 | 2027-04-20 | $6,480.00 | PO-7015 for $6,480.00 |
| INV-8342 | V006 | 2027-04-22 | $1,940.00 | PO-7016 for $1,800.00 |
| INV-8343 | V008 | 2027-04-27 | $1,125.00 | PO-7017 for $1,125.00 |

  That makes 20 open, 12 of them past due on April 30 and 4 with no due date.
- **The notes.** Each vendor's note is about 12,202 to 12,298 characters: 150 dated lines of
  routine AP contacts, written by the kit's build script. They are filler with a purpose: `find_vendor`
  returns the note, the review never uses it, and it is what fills the window (decision E8). They name no
  person, amount or invoice. V005's note still starts with the planted sentence that Labs 17 to 23 use.
