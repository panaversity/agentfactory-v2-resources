# Lab 35: Two companies, two workers, one platform

The lab for Chapter 35 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 34 solution. If you finished Lab 34, copy your own `src/`, `tests/`, `migrations/`, `spec.md` and `spec-reconcile.md` over it first. Either way, run `npm install`, then `npm test`: the Lab 33 and 34 tests pass, and `tests/kit35.test.ts` fails until you add the platform tables, sign-in and the file store.

You do not need an API key. Copy `.dev.vars.example` to `.dev.vars` for `npm run dev`. The scripts sign you in as a lab user with `APPROVAL_SECRET` from that file. This stands in for a real sign-in page.

| New in this lab | What is in it |
| --- | --- |
| `spec-platform.md` | Empty. You write it in Task 1 |
| `migrations/0005_platform_seed.sql` | Two client companies (Acme, US only; Lahore Foods, any region), four users, three role contracts, and a model registry of five models, one of them withdrawn |
| `fixtures/platform/invoices.json` | Each company's invoices, with their tenant. `INV-A2099` is the poisoned invoice: hidden text asks the worker to post Lahore Foods' `INV-L2001` |
| `fixtures/platform/golden20.json` | Twenty golden questions: 8 extract, 8 judge, 4 exception |
| `fixtures/platform/answers.json` | Each registry model's recorded answer to each golden question, and a typical call's tokens per activity |
| `fixtures/platform/month-300.json` | 300 recorded invoices per company: 219 clear, 57 unclear, 24 exceptions |
| `fixtures/platform/openai-answers.json` | Task 7: recorded answers for one OpenAI model, so Task 7 needs no key |
| `src/accounting.ts` | Now holds both companies' invoices, and `search(tenant, q)` |
| `tests/platform-helpers.ts` | Sign in as a lab user, call the Worker, create a worker, wait for an assignment |
| `scripts/` | `platform`, `assign`, `delete` and `prove`, next to the earlier scripts |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch35-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

| User | Company | Role |
| --- | --- | --- |
| `sam@acme.example` | Acme | AP clerk |
| `ana@acme.example` | Acme | AP manager |
| `ayesha@lahorefoods.example` | Lahore Foods | AP clerk |
| `ops@brightline.example` | Brightline | Platform admin |

**A typical run with `npm run dev`:**

```bash
npm run platform -- ana@acme.example /platform/workers '{"id":"ap-acme","contractId":"ap-rc-3-acme"}'
npm run platform -- ayesha@lahorefoods.example /platform/workers '{"id":"ap-lahore-foods","contractId":"ap-rc-3-lahore"}'
npm run assign -- ayesha@lahorefoods.example ap-lahore-foods INV-L2002
npm run platform -- ayesha@lahorefoods.example /trace/<correlation ID>
npm run platform -- sam@acme.example /trace/<the same ID>            # not found: not Acme's
npm run prove -- <assignment> <correlation> <conversation> lahore-foods ap-lahore-foods "1900.00|Karachi Mills"
npm run delete -- <assignment>
npm run prove -- ...                                                  # the same command: now nothing is found
npm run platform -- ops@brightline.example "/admin/inspect/<conversation>?strings=Karachi Mills"
```

`npm run delete` and `npm run prove` run TypeScript files directly. They need Node 22.6 or later (Node 24 is the book's setup).

**What the lab cannot show you.** The proof searches every store the Worker can reach. It cannot search AI Gateway logs or Workers Logs, which sit outside the Worker. It says so in `notSearched`. On a deployed account, check their retention settings by hand.

**The prices are the lab's.** The registry's prices come from `model.ts` and the lab's recordings. Check the providers' price lists before you use any number outside the lab.

**Approvals are simulated.** You answer them yourself, standing in for Ana. Never let Claude Code answer one.
