# Lab 24: how the kit is built, and what is still open

Built on November 30, 2026, from the book's lab page (`knowledge/building-ai-workers/evaluating-ai-workers/lab.md`), the facts file's Chapter 24 section and the build plan's section 1. No key was used, no model was called, and **no run is recorded**. Nothing in the kit or in the end state is a scripted result.

## Files here

| File | What it does |
| --- | --- |
| `build_lab24.py` | `kit`, `end-state` and `check`. Makes the golden set from the kit's `data/`, the worker's prompt version 2, and every merge into Lab 23's files. `check` recomputes every figure the keys give |
| `sync_docs.py` | Writes `docs/chapter-24/` from the book's pages |
| `new/` | Files laid over Lab 23's end state to make the kit |
| `solution/` | Files laid over the kit to make the end state: what a reader makes in Tasks 1 to 7 |
| `record/` | How the recordings will be made, once a key is in the environment. `traces.yaml` is the proposed six conditions |
| `simulate-lab.sh` | A reader's Task 1 on the built zip, then every offline check |
| `verify-tags.sh` | Is `lab24-start` Lab 23's end state plus the kit, and does the end state pass |
| `keys_follow_page.py` | Carries a changed sentence of the page into the key that quotes it |
| `end-state/` | The reference end state. Lab 25 starts from it. In no zip |

To rebuild: `python3 -I build_lab24.py kit ../../labs/brightline-lab-ch24/brightline-ap`, `python3 -I sync_docs.py`, `python3 -I build_lab24.py end-state end-state/brightline-ap`, then `check` on both.

## Decisions followed

E1 (the start is Lab 23's offline reference end state), E2 (end state here, outside every zip), E3 (`agents/ap-worker.md` is built from `prompts/ap-worker.v<N>.md`; the kit adds `v2`), E4 (the 25 answers will be recorded by Lab 22's SDK worker on the practice connector, and the kit says so), E5 (with no key, Tasks 3 and 4 replay the judge under the kit's first rubric), E6 (no job in CI calls a model; the second job replays `eval/runs/<commit>/`), E7 (one trace goes back as case 41, a question).

## Proposals, each TODO(editor)

- **P1.** The line Task 5 cuts: "When you state a policy rule, keep its conditions: the amount it starts at, and whether a step comes before or after payment."
- **P2.** The 15 extraction invoices: the 14 open invoices with a purchase order, and INV-8316, which has none. The other 24 questions and every label but the approver's are drafted from `data/` and `docs/policies/`.
- **P3.** A sales tax of 7.5 percent, and none for V003 (freight) and V007 (the electric utility), so an invoice shows a subtotal and a tax.
- **P4.** The red case is `x14`, INV-8317: $855.81 + $64.19 = $920.00. Its layout calls the subtotal a total.
- **P5.** The four invoice layouts, and the vendor-number line each carries.
- **P6.** The weakened prompt for Ana's second marked run: version 2 without three lines.
- **P7.** Case 41, `q26`: "Which open invoices are over $5,000.00, and who approves them?" (INV-8303, INV-8305, INV-8310).
- **P8.** The agents' permissions: a deny list of Ana's files in `data/golden/` replaces the deny on all of `data/`, so an agent can write `split.yaml` and a new case.
- **P9.** File names: `data/golden/threshold.yaml`, `prompts/extract-invoice.v1.md`, `src/eval/judge.config.json`.
- **P10.** The judge's model, `claude-opus-5-5`, and Task 7's OpenAI judge model, which is a placeholder.
- **P11.** The portal's extraction reads new invoices from a new table, `invoice_inbox`, at 11:00 UTC on weekdays. Nothing fills that table yet.
- **P12.** Which planted condition gives which of the six failure names (`record/traces.yaml`).

## Not built

- Every recording: the replay set, the broken-prompt and new-case runs, the OpenAI fixtures, Ana's two marked runs, her marks, the split, the six traces, and the kit's first rubric. All TODO(run).
- A live path through the hosted worker. The live step uses Lab 22's SDK worker (E4).
- Promptfoo is not pinned and was never run. `ports/openai/checks.test.mjs` tests the checks alone.
- The labs repository's root README note on the old chapter numbers (plan 0.7).
