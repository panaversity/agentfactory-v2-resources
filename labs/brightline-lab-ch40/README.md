# Lab 40: Build the worker from bricks

The lab for Chapter 40 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 39 solution, with a few things changed for Task 1 to find. Work in this folder, not your own Lab 39 folder: copying your own files over it removes what Task 1 looks for. Run `npm install` (if it fails with "edgesOut", run `npm install --legacy-peer-deps`), then `npm test`: the earlier tests pass, and `tests/kit40.test.ts` fails until you build each part.

You do not need an API key, and nothing in this lab needs `npm run dev`. No real money moves: payments go to a test stub.

| New in this lab | What is in it |
| --- | --- |
| `fixtures/bricks/openai-golden.json` | Recorded answers from the second runtime, the OpenAI Agents SDK, for the five golden questions. For each invoice, the n-th call gets the n-th answer |
| `golden/risk.json` | Which golden questions are high-risk, and how many runs each needs (`k`) |
| `fixtures/bricks/handoffs.jsonl` | Eight deliveries of handoffs from the AP worker to the collections worker, three of which the collections worker must refuse |
| `fixtures/bricks/replies/` | One action, a WhatsApp reply, and three pieces of approval evidence that the test signs with `APPROVAL_SECRET` |
| `fixtures/bricks/payments.json` | Each company's pay switch, the approval evidence that turns Lahore Foods' switch on, one signed mandate, four payment requests, three harder cases, and the approved payables they refer to |
| `docs/bricks.md`, `docs/compare.md` | Empty. Claude Code writes them from your answers in Tasks 1 and 5 |
| `tests/kit40.test.ts` | Fails until each part exists, including Task 9's. The parts for the extensions, Tasks 7 and 8, are skipped until their file exists |
| `fixtures/bricks/openai-act.json` | Task 9: the second runtime's recorded tool calls and answers when it does the work |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch40-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**What the second runtime is.** The OpenAI Agents SDK is installed (it came with Lab 35). Its adapter answers from recorded replies, so the comparison is repeatable. The recorded replies are made for this lab: they show the kinds of difference a real second runtime can have, not a measurement of any vendor's model.

**The numbers are yours to check.** Before you approve any comparison, read one run's answer yourself.
