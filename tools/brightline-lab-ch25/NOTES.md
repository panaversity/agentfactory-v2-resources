# Lab 25: how the kit is built, and what is still open

Built on November 30, 2026, from the book's lab page (`knowledge/building-ai-workers/prompts-and-structured-output/lab.md`), the facts file's Chapter 25 section and the build plan's section 2. No key was used, no model was called, and **no run is recorded**, here or in Lab 24. Three fixtures are scripted, as the plan allows (2.4), and each says so in its own file: `tests/fixtures/output/refusal.json`, and `refusal.json` and `incomplete.json` in `tests/fixtures/openai/extract/`. Nothing else in the kit or in the end state stands in for a run.

## Files here

| File | What it does |
| --- | --- |
| `build_lab25.py` | `kit`, `end-state` and `check`. Lays `new/` over Lab 24's end state, makes INV-8340 and Ana's values, and every merge. `check` recomputes every figure the keys give, and fails on a fixture that holds a response and is neither recorded nor marked scripted |
| `sync_docs.py` | Writes `docs/chapter-25/` from the book's pages |
| `new/` | Files laid over Lab 24's end state to make the kit |
| `solution/`, `solution-readme-section.md`, `solution-deploy-section.md` | Files laid over the kit to make the end state: what a reader makes in Tasks 1 to 5 |
| `record/` | How each recording will be made, and `record-fixtures.mts`, which stops with no key |
| `simulate-lab.sh` | A reader's setup step on the built zip, then every offline check |
| `verify-tags.sh` | Is `lab25-start` Lab 24's end state plus the kit |
| `keys_follow_page.py` | Carries a changed sentence of the page into the key that quotes it |
| `end-state/` | The reference end state. Lab 26 starts from it. In no zip |

To rebuild: remove `labs/brightline-lab-ch25/brightline-ap`, then `python3 -I build_lab25.py kit ../../labs/brightline-lab-ch25/brightline-ap`, `python3 -I sync_docs.py <the book's chapter folder> ../../labs/brightline-lab-ch25/brightline-ap`, `python3 -I build_lab25.py end-state end-state/brightline-ap`, then `check` on both.

## Decisions followed

E1 and E2 (the start is Lab 24's reference end state, and this lab's end state is here, outside every zip), E10 (a story condition is recorded in the tries the plan gives, and scripted only after that, with the page saying so: nothing is scripted under E10 yet, because nothing was tried), E12 (the setup step has no key), E17 (the policy task waits: no `schemas/policy.schema.json`). Lab 24's choices are kept: one run-folder shape, `npm run eval` with exit 2 when nothing is recorded, the threshold file, 7.5 percent tax, `x14` as the red case.

## Proposals, each TODO(editor)

- **Q1.** INV-8340: dated 2027-04-16, subtotal $2,480.00, tax $186.00 (7.5 percent), total $2,666.00 (the facts file, O25.1).
- **Q2.** INV-8340 names no purchase order, so `poNumber` is null and no row is added to `data/purchase-orders.csv`.
- **Q3.** Its "new layout": terms at the top as "Net 30 days", the date as "Issued: 16 April 2027", and the amounts as "Net amount", "Sales tax" and "Balance due".
- **Q4.** It is case `x16`, an extraction marked hard, and the 42nd case.
- **Q5.** The due-date code is `src/extract/due-date.ts`, with a Python twin, and the kit ships it. No page names the file. It raises on terms that are not one of the five.
- **Q6.** `get_invoice` takes one input, `number`. Its result is the invoice's text as one JSON string, and an error with no text for another invoice's number.
- **Q7.** On OpenAI the port keeps `get_invoice`, as a strict function, so the 16 cases take 32 requests. The page's EDITOR note leaves this open, and OpenAI advises untrusted input in user messages.
- **Q8.** The code checks an answer against the full schema with its own small checker, `src/extract/json-schema.ts`, and adds no package. It refuses a schema keyword it does not know.
- **Q9.** The higher limit is twice the first (1024, then 2048). A value failure is sent back at most twice, and the tool is asked for at most twice.
- **Q10.** The portal's count by gate reads a new column, `gate`, on `invoice_extractions` (migration 0006). The same migration adds `known_records`, the vendors and purchase orders the value gate checks against. Nothing fills it, as nothing fills `invoice_inbox` (Lab 24's P11).
- **Q11.** `taxCents` is 0 on an invoice with no tax line, as Lab 24's version 1 prompt already says (O25.5). The prompt's versions 2 and 3 keep that sentence.
- **Q12.** Names: `tests/fixtures/extract/inv-8340-morning.json`, `tests/fixtures/extract/v2/` and `v3/`, `tests/fixtures/openai/extract/`, `npm run test:output:py`, `npm run test:port`, `npm run schema:probe`, `src/extract/get-invoice.ts`.

## Still open, and not proposed

- **O25.3.** The broad rewrite's words, and the two cases it breaks. They come from a recording, in up to three rewrites.
- **O25.4.** The morning report's counts for Monday, April 19, 2027.
- **O25.8.** The cost of each live step.
- Whether the model reads INV-8340's terms as "Net 30 days" on the first prompt, and whether it reads INV-8317's total as its subtotal. Both are the story's conditions, and only a run shows them.

## What the book's page needs

1. The setup step cannot show "40 of 41" until Lab 24's runs are recorded. The page's notice should say that no run is recorded yet, or the step waits.
2. Task 2, step 3, Task 3, step 1 and Task 4, step 4 use fixtures that are not recorded. Task 4's `refusal.json` is scripted, and the page should say so (decision E10's wording).
3. Task 5, step 1 says "Run the recorded tests in `tests/fixtures/openai/` first." The fixtures are in `tests/fixtures/openai/extract/`, two of them scripted, and the kit holds no test for them: the reader writes the tests in step 4. Change step 1 to read the two fixtures, or have the kit ship a test.
4. The page's OPEN comments can name the files as built: `prompts/extract-invoice.v1.md`, `v2.md` and `v3.md`, `data/golden/threshold.yaml`, `data/invoices/new/INV-8340.txt`, and `npm run test:output` with `npm run test:output:py`.
5. Task 3, step 1 says "from the files in `data/invoices/new/`": Ana's values are in that folder's `README.md`.
6. Task 4, step 6 names "the morning report": it is the portal's, `apps/portal/src/pages.ts`.
7. Task 5 should say how the invoice's text reaches the model on OpenAI (Q7), and so how many requests step 5 sends.
