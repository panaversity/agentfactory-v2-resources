# Lab 26: how the kit is built, and what is still open

Built on November 30, 2026, from the book's lab page (`knowledge/building-ai-workers/context-engineering/lab.md`, a draft), the facts file's Chapter 26 section and the build plan's section 3. No key was used, no model was called, and **no run is recorded**, here or in Labs 24 and 25. Two files are scripted, as decisions E9 and the plan (3.4) allow, and each says so in its own first lines: `traces/hosted-month-end-events.jsonl` and `tests/fixtures/compaction/empty-summary.json`. `sessions/month-end-tool-results.jsonl` is not a model's output: the practice connector's own code made it from `data-month-end/`. Friday's run, `traces/month-end-drift.jsonl`, is in neither the kit nor the end state, because no try was made (E10).

## Files here

| File | What it does |
| --- | --- |
| `build_lab26.py` | `kit`, `end-state`, `check`, `size` and `scripted-drift`. Lays `new/` over Lab 25's end state, makes `data-month-end/`, the tool results and the hosted events, and every merge. `size` estimates the session's tokens with no model call. `check` recomputes every figure the keys give, and fails on a file that holds a response and is neither recorded nor marked scripted |
| `connector_calls.py` | Calls the practice connector's own functions on `data-month-end/`, so the tool results are what the connector would send |
| `sync_docs.py` | Writes `docs/chapter-26/` from the book's pages |
| `new/` | Files laid over Lab 25's end state to make the kit |
| `solution/`, `parts/`, `solution-readme-section.md`, `solution-deploy-section.md` | What a reader makes in Tasks 1 to 6, laid over the kit to make the end state |
| `record/README.md` | How each recording will be made |
| `simulate-lab.sh` | A reader's setup step on the built zip, then every offline check |
| `verify-tags.sh` | Is `lab26-start` Lab 25's end state plus the kit, and does the end state pass |
| `keys_follow_page.py` | Carries a changed sentence of the page into the key that quotes it |
| `end-state/` | The reference end state. Lab 27 starts from it. In no zip |

To rebuild: remove `labs/brightline-lab-ch26/brightline-ap`, then `python3 -I build_lab26.py kit ../../labs/brightline-lab-ch26/brightline-ap`, `python3 -I sync_docs.py <the book's chapter folder> ../../labs/brightline-lab-ch26/brightline-ap`, `python3 -I build_lab26.py end-state end-state/brightline-ap`, then `check` on both.

## Decisions followed

E2 (the end state is here, outside every zip), E3 (one rules file: `prompts/ap-worker.v3.md` and `v4.md`, each built into `agents/ap-worker.md`), E8 (the window reaches the 50,000 trigger through longer AP notes on each vendor, in a data folder of its own for April 30), E9 (the hosted session's events are scripted, and the kit says so), E10 (Friday's run is recorded in up to three tries and scripted only after that: nothing is scripted under E10 yet), E11 (`find_vendor` takes an optional input that lists fields), E12 (the setup step has no key).

## Proposals, each TODO(editor)

- **R1.** None of the 16 invoices open on April 5 is paid by April 30. INV-8340 (Lab 25) is open, due 2027-05-16. With R2, 20 are open: $58,926.13, 12 past due, 4 with no due date (O26.1).
- **R2.** Three new invoices: INV-8341 (V003, 2027-04-20, $6,480.00, PO-7015, matched), INV-8342 (V006, 2027-04-22, $1,940.00, PO-7016 for $1,800.00) and INV-8343 (V008, 2027-04-27, $1,125.00, PO-7017, matched).
- **R3.** Each vendor's note in `data-month-end/` keeps its one sentence, then 150 dated lines of routine AP contacts drawn from 14 sentences. They name no person, amount or invoice, and hold no instruction (O26.2). About 12,200 characters a note.
- **R4.** The folder is `data-month-end/`, and the practice connector takes `--data=` and `--port=` (`npm run connector:month-end`). `data/` is unchanged, so every earlier lab's test passes.
- **R5.** A trace is JSON Lines: one `run` line, one `turn` line for each request with the messages it added and the whole response, one `end` line. Names: `npm run replay`, `npm run month-end`, `sessions/month-end.config.json`.
- **R6.** The review's format: JSON, `{"review":[{"invoice","decision","reason"}]}`, with the policy line inside the reason. The session's first message opens "Today is Friday, April 30, 2027." The lab's own day is Monday, May 3, 2027.
- **R7.** The review check is appended to `src/hosted/check-triage.ts`, with `npm run check:review`. It is TypeScript only.
- **R8.** `find_vendor`'s new input is `fields`, a list. It is in the practice connector and `tools/ap-tools.json` only.
- **R9.** The memory folder is `data/memory/org_brightline/dave/`.
- **R10.** The clearing: trigger 8,000 tokens, keep 3 tool uses, clear at least 2,000. The first proposal, 20,000 and 5,000, was above the session's size after Task 3's cut, about 14,000 tokens, so it would never clear. The context-editing page sets no minimum for either (its defaults: trigger 100,000, `clear_at_least` none). By `size`, 8,000 is first reached at about turn 33 after the cut, with about 3,700 tokens of tool results older than the last 3 tool uses, so one clearing can take 2,000. Both numbers wait for a run.
- **R10a.** Task 4's copy of the settings, `sessions/month-end.task-4.config.json`: the main file with the clearing left out and `find_vendor_fields: "none"`, which has the loop (`toolInput()` in `src/loop/session.ts`) send each `find_vendor` call with no `fields`. The AP notes then reach the 50,000 trigger again, at about turn 40. The record's runs 6 and 7 use it. `build_lab26.py check` holds it to the main file.
- **R11.** `prompts/month-end-summary.v1.md`, the summary's instructions. After a summary, the reference loop sends the progress file's text in the next user message (`after_summary: "send_progress_file"`): which of step 4's two ways is kept waits for a run.
- **R12.** Task 5: `src/sdk/vendor-lookup.ts` and `src/sdk/month-end.ts`, with `npm run month-end:sdk`. The parent's changed instructions are `prompts/ap-worker.subagent.md`.
- **R13.** The session's limits: 80 turns, $1.00, 30 minutes, on `claude-sonnet-5-5`. Prices are empty until the day of a run (O26.4, O26.8).
- **R14.** The reference decisions of the scripted session: 7 problems (INV-8303 and INV-8342 over the purchase order; INV-8305 and INV-8341 for approval; INV-8310, INV-8316 and INV-8340 with no purchase order) and 13 ok. They are in tests and the kit's sizing only, never in a key as a model's answer.

## Not settled

1. **After Task 3's cut at the tool, no summary arrives.** By the kit's estimate (4 characters a token) the session is about 77,000 input tokens, 63,000 of them `find_vendor` results, and the trigger is reached at turn 40, after 12 invoices. With the notes cut, the whole session is about 14,000 tokens, far below the lowest trigger a summary by threshold takes. The page now expects that in Task 3, and Task 4's live runs use R10a's copy, with every field and no clearing. Task 3's request with both edits still needs only its status code. Whether the run with R10a's copy is summarized waits for the run.
2. With a summary at turn 40, the invoices the check fails are the ones called a problem after it. In the E10 fallback they are INV-8316, 8340, 8341 and 8342, with ok invoices between them: "together at the end" is true of the turns, not of every row.
3. `prompts/ap-worker.subagent.md` is not a new `ap-worker.v<N>.md`: a version that stops the parent calling `find_vendor` would break the loop and hosted workers built from the same file.
4. Version 4's progress-file lines reach the hosted worker, which has no memory tool. The lines begin "when you have the memory tool".
5. The staging connectors (`servers/ap-ts`, `py/brightline_ap/connector.py`) do not take `fields`: their tests need a database.
6. No Python twin of the session code, the memory handler or the review check.
7. Unverified against a live API, each TODO(run): the role of the message that carries a compaction block on demand, the placeholder a clearing leaves, and whether `tools: ["Agent"]` is how the pinned Agent SDK lets the parent start `vendor-lookup`.

## What the book's page needs

1. Say that Friday's run is not recorded yet, so the setup step cannot show its replay, and Task 1's steps 1, 2 and 5 and Task 2's steps 1 to 5 wait. If the run is scripted after three tries, say so (E10, the page's third OPEN).
2. Say that `traces/hosted-month-end-events.jsonl` is scripted (E9), at Task 4, step 7, and that the empty-summary fixture is scripted.
3. Name what the kit ships: `sessions/month-end.config.json`, `data-month-end/`, `sessions/month-end-tool-results.jsonl`, `npm run replay`, `npm run month-end`, `npm run connector:month-end`; and what the reader makes: `npm run check:review`. The OPEN comments can take these names.
4. Tasks 3 and 4: say what the reader does when the cut at the tool leaves the window below 50,000 tokens (Not settled, 1). Done on the page: Task 4 reads Task 2's summary, and its live runs send every field with the clearing off (R10a). The page's OPEN at Task 3 on the clearing's values can take R10's 8,000 and 2,000.
5. Task 5, step 4: name where the parent's changed instructions go (Not settled, 3).
6. Task 5, step 7: the kit has a `CLAUDE.md` at the root already, so "add one line, then take it out", not "delete the file".
7. Task 1: the page's C26.3 is settled: version 2's sentence has no "for each".
8. Task 2: say whose memory folder the progress file is in (R9).
9. Task 6: say the tool results file is made by the connector's code, not recorded from a model.
