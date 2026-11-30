# Lab 32: Choose the foundation, with evidence

The lab for Chapter 32 of The AI Agent Factory, "Choosing the Foundation". `LAB.md` is the book's page for this lab.

You need Node.js 24 or later and Claude Code. You do **not** need an API key: every test runs on recorded model answers. Set your Cloudflare billing notification in Task 0 anyway; later labs deploy.

Run `npm install`, then `npm test`. Every test fails at the start, because there is no worker yet. That is expected: Claude Code builds two in Tasks 2 and 3.

| Folder or file | What is in it |
| --- | --- |
| `spec.md` | A template. You fill it in, in Task 1 |
| `CLAUDE.md`, `AGENTS.md` | The `CLAUDE.md` from 32.8, and what Claude Code needs for each task |
| `src/index.ts` | The routes for `npm run dev` and the scripts |
| `src/ledger.ts` | The test ledger: Brightline's accounting system, as its own Durable Object. It survives a crash of the worker |
| `src/recorded.ts`, `fixtures/` | Recorded answers for the Pi Durable worker: Claude Haiku 5.5 (`haiku`) and an economy model (`economy`) |
| `src/recorded-sdk.ts` | Recorded answers for the OpenAI Agents SDK worker |
| `src/model.ts` | Prices, from the book's cost model |
| `golden/`, `tests/golden.test.ts` | The five golden AP questions, for Task 5 |
| `tests/helpers.ts` | The crash, restart and wait helpers for your tests |
| `scripts/` | `npm run send`, `answer`, `crash` and `ledger` |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch32-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**Recorded answers.** For each model call, the recorded model reads the last tool result and gives the answer recorded for it. So your tools must return results that start the way `AGENTS.md` says. The recorded answers never read a counter or an ID, so they keep working after a crash.

**The crash is real.** `npm run crash` and the `armCrash` helper really abort the Durable Object right after the ledger call. Nothing is mocked except the model.

**Approvals are simulated.** Ana Morales is a character. You answer her approvals yourself, as a learner standing in for her. Never let Claude Code answer one.
