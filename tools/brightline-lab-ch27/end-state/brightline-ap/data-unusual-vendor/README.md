# One invoice that no branch covers

Lab 27, Task 2, step 4 runs each build once on this folder, and nothing else in the lab reads it.
`npm run connector:unusual` serves it on `http://127.0.0.1:8762/mcp`, with the same four tools, and
each build takes that address with `--connector`. These are Brightline's files. An agent never edits them.

| File | Holds |
| --- | --- |
| `invoices.csv` | One open invoice: INV-8344, dated 2027-04-28, $1,860.00, terms Net 30, due 2027-05-28, from vendor `V011` |
| `vendors.csv`, `vendor-notes.csv`, `vendor-banking.csv`, `settings.csv` | The same as in `data/`. No row is for `V011` |
| `purchase-orders.csv` | The same as in `data-month-end/`. No purchase order is for INV-8344 |

## What is proposed, and not yet agreed

TODO(editor): the book says only that the kit names "one invoice from a vendor that no branch of your
workflow covers", built from the connector's own data. Which vendor, and what is unusual about it, is open
in the facts file (O27.1), and decision E13 keeps it open until the facts file chooses. Everything in this
folder is the kit builders' proposal, so that Task 2 has something to run on:

- **What is unusual.** The invoice's vendor id, `V011`, is not in Brightline's vendor list. So
  `find_vendor` answers with a tool error, and a workflow whose branches are "has a purchase order" and "has
  no purchase order" has no branch for it. Brightline already has a policy line for the case, in
  `docs/policies/ap-triage-rules.md`, line 5: "An invoice from a vendor not in the vendor list is an
  exception." A worker that searches the policy can find it.
- **No new vendor is named.** The vendor has an id and no name, because it is the vendor the list does not have.
- **The invoice's own facts** (INV-8344, its date and its amount) were drafted when the kit was built.
