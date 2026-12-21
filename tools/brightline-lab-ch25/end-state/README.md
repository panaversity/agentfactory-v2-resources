# Lab 25's reference end state

`brightline-ap/` is the repository as it stands after a reader finishes every task of Lab 25. Lab 26's kit starts from it. It is in no zip, and no learner sees it.

**It is a reference build, and it has not been run live.** It was written from the lab's page with no API key. No model was called, no answer is recorded, and no person or agent has worked the tasks. It passes every offline check, and that is all it claims. Every figure a run must supply is blank, with TODO(run). Three fixtures in it are scripted, written by hand from the response shapes the two AI vendors document, and each says so.

`python3 -I ../build_lab25.py end-state brightline-ap` rebuilds it: the kit, with `../solution/` laid over it, prompt version 2, case 42 and the threshold at 42 of 42.

## Every choice made here

Each is a proposal for the editor (`../NOTES.md`, Q1 to Q12), or follows a decision (E1, E2, E10, E12, E17).

| Choice | What was chosen |
| --- | --- |
| The prompt's versions | `prompts/extract-invoice.v2.md` is version 1 with one sentence changed: "the total, including tax". `v3.md` no longer asks for JSON, tells the model to call `get_invoice`, and says what `null` and "other" are for. `src/extract/extract-invoice.ts` names the version in one line |
| INV-8340 (Q1 to Q4) | Case `x16`: V001, 2027-04-16, Net 30, no purchase order, $2,480.00 + $186.00 = $2,666.00 |
| The threshold | 42 of 42, and no case named |
| The full schema | `schemas/invoice-extraction.schema.json`: eight required fields, the terms enum with "other", `poNumber` as a union with null, a closed object, and 14.5's ranges |
| What is sent | `src/extract/api-schema.ts` strips `minimum`, `maximum`, `multipleOf`, `minLength` and `maxLength`, and puts the rest in `output_config.format` |
| Checking the schema in code (Q8) | `src/extract/json-schema.ts`, the repository's own checker, in two parts: the shape for the second gate, the ranges for the third gate's first check. No package was added |
| `get_invoice` (Q6) | A strict tool with one input, `number`. Its result is the invoice's text as one JSON string. Tool choice is `auto`, and an answer with no call before it stops at the gate `stop reason` |
| The value checks | Five, in 25.9's order: ranges, total, vendor, purchase order, terms that are not "other" |
| The gates (Q9) | `src/extract/gates.ts`. The stop reason is read first. A cut answer gets one more request at twice the limit. A value failure the invoice can settle is sent back at most twice. Terms of "other" are never sent back |
| The due-date code (Q5) | `src/extract/due-date.ts`, from the kit. Only `gates.ts` calls it, and every test asserts it was not called for a stopped answer |
| The morning report (Q10) | `apps/portal/src/pages.ts` shows the count by gate, from the column `gate` that migration 0006 adds. The table `known_records` holds the vendors and purchase orders the value gate checks against, and nothing fills it yet |
| The suite | `src/eval/run.ts` marks an extraction through the same gates, from the recorded requests and responses of a run. `scripts/eval-live.ts` records them |
| The OpenAI port (Q7) | `ports/openai/extract/extract.ts`: the Responses API, the schema in `text.format` with `strict` on and its ranges kept, a `refusal` item and a status of `incomplete` mapped to stop reasons, and then the same `gates.ts` and `validate.ts`. `get_invoice` is kept, as a strict function |
| The Python twins | `py/brightline_ap/extract/`, with `py/tests/test_output.py` |

## The offline checks, as run on November 30, 2026

Clean: `npm run typecheck`, `typecheck:sdk`, `typecheck:portal`, `check:agent-config`, `agent:build -- --check`, and in Python `check:py` and the four `typecheck:*:py`.

| Command | Passed | Skipped, each waiting for a recording |
| --- | --- | --- |
| `npm run test:output` | 62 | 3 |
| `npm run test:port` | 10 | 1 |
| `npm run test:eval`, `test:portal`, `test:hosted`, `test:loop`, `test:sdk` | 61, 55, 32, 32, 15 | |
| `npm test`, `test:auth`, `test:promptfoo` | 4, 30, 3 | |
| `npm run test:output:py` | 12 | 2 |
| `npm run test:eval:py`, `test:hosted:py`, `test:loop:py`, `test:sdk:py` | 11, 7, 22, 13 | |

`npm run eval` and `npm run eval:py` exit 2: nothing is recorded.

## Not here

- Any recording. `npm run eval` and `npm run eval:py` exit 2 today, so no report shows 42 of 42.
- The broad rewrite, the morning answer for INV-8340, the cut answer and the wrong total: each place says what it will hold.
- The pull requests, the two reviews, and the tag `ch25`. Lab 26's builder makes the first commit.
- The open-weight part of Task 5, and the policy task (E17).
- Anything that fills `invoice_inbox` or `known_records`, and so a morning report with counts.
- A run of the port on OpenAI, or of `npm run schema:probe`.
