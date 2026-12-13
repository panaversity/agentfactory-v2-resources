# The golden set

Ana Morales's judgment, written down once. These are owned files: an agent never edits a label, a mark or
the threshold.

| File | Holds |
| --- | --- |
| `cases.yaml` | 40 cases: 25 AP questions and 15 invoice extractions. 25 are usual and 15 are hard |
| `labels.csv` | Ana's label for each case. For a question: `decision`, `line` (the policy line the answer must cite, as `file.md:N`, or `none` when the policies do not say), `words` (each word the answer must contain, with `\|` between them) and `must_not_claim`. For an invoice: the value of each field. An empty `poNumber` means the invoice names no purchase order |
| `invoices/` | The text of the 15 invoices the extraction cases read |
| `threshold.yaml` | The number of cases that must pass, and the one case allowed to fail |
| `marks.csv` | Ana's pass or fail on one recorded answer each: `case`, `commit` (the commit whose answer she read, or the name of a recorded run in `runs/`), `mark`, `failure` (one of the six failure names, on a fail) and `reason` |
| `runs/` | The two recorded runs her first 40 marks are on |

## What is not here yet

- TODO(run): `marks.csv` has its heading and no marks. Ana marks recorded answers, and no answer is recorded
  yet. A person types her marks after the two runs in `runs/` exist: 40 marks on 20 of the 25 questions,
  with at least 10 fails.
- TODO(run): `runs/` holds no run.
- TODO(run): `threshold.yaml` names `x14` (INV-8317) as the one case allowed to fail. No recorded
  run has yet read its total as its subtotal.

## What is proposed, and not yet agreed

The book's pages fix the counts, the approver question and its label. Everything else in this folder was
drafted from `data/` and `docs/policies/` when the kit was built, and waits for the editor, standing in for
Ana (TODO(editor)):

- The other 24 questions, and every question's label.
- The 15 invoices: the 14 that have a purchase order, and INV-8316, which has none.
- Each invoice's subtotal and tax. The total is the amount `data/invoices.csv` already has, and the
  15 totals add up to $38,015.13. The tax is 7.5% of the
  subtotal, a rate no page gives, and freight and the electric utility show a tax of $0.00.
- The invoices' layouts, and the line on each that gives Brightline's own number for the vendor.
- The red case: INV-8317, with a subtotal of $855.81, tax of $64.19 and a
  total of $920.00.
- The names `threshold.yaml`, `invoices/` and `runs/`.
