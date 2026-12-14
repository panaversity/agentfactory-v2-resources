# Lab 38: Run the reference day

The lab for Chapter 38 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 37 solution, the First Reference Worker. If you finished Lab 37, copy your own `src/`, `tests/`, `migrations/`, `docs/` and specs over it first, but keep the files this lab adds (below) and `src/db.ts`. Either way, run `npm install`, then `npm test`: the earlier tests pass, and `tests/kit38.test.ts` fails on Tasks 1 to 7 until you build them. Tasks 8, 9 and 10 are skipped until their files exist.

You do not need an API key, and nothing in this lab needs `npm run dev`.

| New in this lab | What is in it |
| --- | --- |
| `fixtures/ambient/reference-day.jsonl` | Tuesday 24 November as 55 events: the 07:30 brief, Metro Flour's request at 08:00, the same request again at 08:01 with 49 routine items, a restart at 08:15, a redelivery at 08:16 and the oven repair at 08:30 |
| `fixtures/ambient/quiet-days.jsonl` | Three quiet days, 17 to 19 November, every event labelled `material: false` |
| `fixtures/ambient/books.json` | Lahore Foods' books at 07:00: balance, payroll, card settlements, Friday's approved run, the invoice |
| `fixtures/ambient/answer-key.json` | The day's answer, checked by a person: two notifications on one task, two model calls, the options in each revision |
| `fixtures/ambient/replies.json` | The model's recorded replies for the day's two steps. One of them proposes something the code must refuse |
| `fixtures/ambient/whatsapp-yes.json`, `later-bank-line.json` | For Task 7: a "yes" sent on WhatsApp, and a customer payment at 09:10 |
| `fixtures/ambient/history.jsonl` | For Task 10: three months of Lahore Foods' history, with supplier bills, payroll, supplier questions and a mailbox no duty watches |
| `fixtures/ambient/portal/`, `src/standins/browser.ts` | A stand-in for Cloudflare's Browser Run, with Metro Flour's customer portal behind it. One page carries a hidden instruction |
| `fixtures/ambient/sandbox/`, `src/standins/sandbox.ts` | A stand-in for Cloudflare's Sandbox, with a recorded reconciliation job. October's output has a wrong total |
| `src/ambient/model.ts` | The model for the duty, answering from the recorded replies. It needs the company's key from the vault, and returns the cost |
| `src/db.ts` | As in Lab 37, plus `transaction()`: several statements, all saved or none |
| `migrations/0008_standins.sql` | The portal's and the sandbox's own tables. Your tables go in `0009` and later |
| `tests/kit38.test.ts` | The kit test |
| Answer keys (not in this folder) | One file per task, and a complete solution, each a download of its own (see `LAB.md`). Unzip the solution outside this folder, and try each task before you open its key |

**Two things are planted for you to find.** Task 1 finds one, Task 6 the other.

**The numbers are yours to check.** Before you approve a balance, work it out by hand from `books.json`.
