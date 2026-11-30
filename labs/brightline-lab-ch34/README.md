# Lab 34: Workers delegate, Workflows execute

The lab for Chapter 34 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 33 solution. If you finished Lab 33, copy your own `src/`, `tests/`, `migrations/`, `spec.md` and `REVIEW.md` over it first. Either way, run `npm install`, then `npm test`: the Lab 33 tests pass, and `tests/kit34.test.ts` fails until you add the Workflow, the queue and the coordinator.

You do not need an API key. Copy `.dev.vars.example` to `.dev.vars` for `npm run dev`.

| New in this lab | What is in it |
| --- | --- |
| `spec-reconcile.md` | Empty. You write it in Task 1 |
| `fixtures/month/` | November's invoices and purchase orders for Acme (30) and Lahore Foods (10). Some match exactly, some differ in amount, and five are unclear |
| `fixtures/*/match.json` | Recorded model answers for the unclear cases, for both models |
| `src/contract.ts` | The role contract's rules: who reviews reports, how long to wait, the budgets, the clients and their time zones |
| `src/recorded.ts` | Now with a `before` hook, so each model call can reserve budget first |
| `src/ledger.ts` | Now with a second crash point, `after-create` |
| `tests/recon-helpers.ts` | Helpers for the Workflow, the coordinator, reviews and signed web events |
| `scripts/` | `event`, `process`, `review` and `revoke`, next to Lab 33's scripts |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch34-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**What the tests can and cannot do.** The Workflow test tools can make a step fail, skip retry delays and end a wait at once. They cannot move a Workflow's clock, and the test clock from Lab 33 moves only a conversation's time. So the 7-day review timeout is tested with `forceEventTimeout`, and a reminder in a conversation with `npm run advance`.

**Test 2 is a simulation.** A real interruption in the middle of step 4 needs the Workflow engine to restart. The lab's tests make step 4 fail once instead, through a test fault, and check that steps 1 to 3 do not run again. On a deployed account, you can watch a real restart in the dashboard.

**Approvals and reviews are simulated.** You answer them yourself, standing in for Ana Morales. Never let Claude Code answer one.
