# Lab 39: Switch the provider, then choose one

The lab for Chapter 39 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 38 solution, with four changes for you to find: the model now calls a provider over a wire you can watch, the re-plan remembers the provider's conversation, the morning brief warms up the providers, and the reply is polished just before it goes out. Start from this folder rather than copying your own Lab 38 over it: the kit reads the Lab 38 solution's tables. Run `npm install`, then `npm test`: the earlier tests pass, and the three `kit39` files fail until you build the tasks.

You do not need an API key, and nothing in this lab needs `npm run dev`.

| New in this lab | What is in it |
| --- | --- |
| `src/standins/providers.ts` | Three stand-in providers behind one `send()`. It counts every request that reaches a provider, in bytes. A provider that keeps a conversation reads only its own |
| `fixtures/models/replies.json` | Each provider's recorded replies for the reference day. One provider proposes something the code must refuse |
| `fixtures/models/prices.json` | Lab prices for the three models, read on 13 December 2026 |
| `fixtures/models/cases.json`, `held-out/cases.json` | The duty's ten cases to tune on, and four practice held-out cases to score but never tune on (your instructor checks your league on four unseen ones). Six are high-risk |
| `fixtures/models/runs/` | Each model's graded runs: three per case, with whether it was right, whether a reviewer accepted it, and the review minutes |
| `fixtures/models/policy-lahore-foods.json` | Farah Malik's provider policy, for Task 4 |
| `docs/benchmarks.md` | Empty tables for Task 6 |
| `src/ambient/model.ts`, `src/ambient/day.ts`, `src/ambient/revision.ts`, `src/health.ts`, `migrations/0011_conversation.sql` | The Lab 38 worker as it stands at the start of this lab. Four things in these files are for you to find |
| `tests/kit39.test.ts`, `kit39-switch.test.ts`, `kit39-prohibit.test.ts`, `kit39-helpers.ts` | The kit test. Tasks 3 and 4 have their own files, so each starts from a fresh record |
| Answer keys (not in this folder) | One file per task, and a complete solution, each a download of its own (see `LAB.md`). Unzip the solution outside this folder, and try each task before you open its key |

