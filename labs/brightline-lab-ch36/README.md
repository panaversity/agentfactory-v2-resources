# Lab 36: A worker that learns, on any model

The lab for Chapter 36 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 35 solution. If you finished Lab 35, copy your own `src/`, `tests/`, `migrations/` and specs over it first. Either way, run `npm install`, then `npm test`: the earlier tests pass, and `tests/kit36.test.ts` fails until you add the learning tables and the two Workflows.

You do not need an API key. Copy `.dev.vars.example` to `.dev.vars` for `npm run dev`.

| New in this lab | What is in it |
| --- | --- |
| `spec-learning.md` | Empty. You write it in Task 1 |
| `fixtures/learning/month.json` | 300 recorded Acme assignments for November: 210 accepted with no correction, 75 accepted after a correction, 10 rejected, 5 failed. One record carries a poisoned supplier note |
| `fixtures/learning/invoice-texts.json` | The invoices' text, for the typed tool in Task 5 |
| `fixtures/learning/golden-visible.json`, `heldout.json` | The golden set, split: 8 cases dreaming may see, 12 it may not |
| `fixtures/learning/reflect/` | Dreaming's recorded answers: three memory candidates and one procedure (Claude Haiku), and a second set for Task 7 |
| `fixtures/learning/heldout-answers.json`, `judge.json` | The worker's recorded answers on the held-out cases, and the judges' verdicts |
| `migrations/0007_learning_seed.sql` | Reflect scores in the registry, Acme's contract with a learning budget, and the golden set |
| `src/db.ts` | Now runs a query as a Postgres role: `db(env, "dreaming")` |
| `src/embed.ts` | A free, local stand-in for an embedding model |
| `tests/learning-helpers.ts` | Make a learning worker, run dreaming and evaluation, read candidates |
| `scripts/` | `learn` and `inject`, next to the earlier scripts |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch36-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**A typical run with `npm run dev`:**

```bash
npm run platform -- ana@acme.example /platform/workers '{"id":"ap-acme","contractId":"ap-rc-4-acme"}'
npm run learn -- load-month '{}'
npm run learn -- dream '{"runId":"dream-1"}'
npm run learn -- candidates                      # two validated, one rejected, one proposed
npm run learn -- candidates/<id>                 # the candidate, its report and its moves
npm run learn -- approve/<id> '{}'               # as Ana; try LAB_USER=sam@acme.example too
npm run learn -- canary/<approval ID> '{}'
npm run learn -- run '{"n":100,"runId":"c1"}'
npm run learn -- check-canary '{}'
npm run inject -- canary-error                   # before the second canary's run
npm run learn -- notifications
npm run learn -- report?month=2026-11
```

**What the lab simulates.** The month of work is recorded, not live. A canary or a replayed month works out each assignment's outcome from the recording: a correction that a verified memory in the release fixes is counted as not needed, and the typed tool replaces the extract call where it recognises the layout. The local database checks Postgres roles and ranks memories in code; on Neon you use real roles and pgvector.

**Approvals are yours.** You approve candidates, standing in for Ana. Never let Claude Code approve one.
