# Lab 33: The AP worker that waits and does not pay twice

The lab for Chapter 33 of The AI Agent Factory, "Building a Durable AI Worker". `LAB.md` is the book's page for this lab.

You need Node.js 24 or later and Claude Code. You do **not** need an API key: every test runs on recorded model answers. Cloudflare and Neon are needed only for Task 6, when you deploy.

Run `npm install`, then `npm test`. Every test fails at the start, because there is no worker yet. That is expected: Claude Code builds it in Task 2.

| Folder or file | What is in it |
| --- | --- |
| `spec.md` | Empty. You write it in Task 1 |
| `REVIEW.md` | Empty. Copy the review checklist from 33.8 into it |
| `AGENTS.md`, `CLAUDE.md` | What Claude Code needs: the pinned packages, the rules, and the names the lab's files expect |
| `src/ledger.ts` | The test ledger: Brightline's accounting system, as its own Durable Object. It survives a crash of the worker |
| `src/db.ts` | The worker's record: Neon when `DATABASE_URL` is set, otherwise a local stand-in with the same SQL |
| `src/recorded.ts`, `src/fixtures.ts`, `fixtures/` | The recorded model answers, for Claude Haiku 5.5 (`haiku`) and an economy model (`economy`) |
| `src/accounting.ts`, `fixtures/invoices.json` | The invoices and purchase orders the tools read |
| `fixtures/batch-50/` | The 50 invoices for Task 6 |
| `src/test-clock.ts` | The test clock: moves a conversation's time forward, so a 3-day wait ends in seconds |
| `src/model.ts` | Prices, from the book's cost model |
| `golden/` | The five golden AP questions |
| `tests/helpers.ts` | The crash, restart, clock and approval helpers for your tests |
| `tests/golden.test.ts`, `tests/batch.test.ts` | The golden questions, and the 50 invoices priced on the local runtime |
| `scripts/` | `npm run send`, `crash`, `ledger`, `advance` and `batch:live` |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch33-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

## Three things to know

**Recorded answers.** The model in this lab is recorded. For each model call, it looks at the last tool result and gives the answer recorded for it. So your tools must return results that start the way `AGENTS.md` says, such as `matched; approval needed`. The recorded answers never read a counter or an ID, so they keep working after a crash.

**The crash and the clock are real.** `npm run crash` really aborts the Durable Object right after the ledger call. `npm run advance -- 3d` moves the conversation's own clock, which Pi reads, and then runs its alarm. Nothing is mocked except the model.

**The local stand-in for Postgres.** Step 5 records the worker in Postgres. In tests, and without `DATABASE_URL`, `src/db.ts` sends the same SQL to a small SQLite object instead. On Neon, apply the files in `migrations/` yourself, then set `DATABASE_URL` with `npx cf workers secrets update DATABASE_URL`.

## Approvals are simulated

Ana Morales is a character. When an approval link appears, you answer it yourself, as a learner standing in for her. Never let Claude Code answer an approval.
