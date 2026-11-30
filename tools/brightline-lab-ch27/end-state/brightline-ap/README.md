# brightline-ap

A small accounts payable (AP) toolkit for Brightline Wholesale Supply, a made-up U.S. wholesaler, with an MCP connector that people reach by signing in, serving several companies from one Postgres database. You do not need any earlier chapter to use it.

| Folder | What it holds |
| --- | --- |
| `data/`, `data-cedar/`, `data-juniper/`, `data-conformance/` | Each company's AP files, loaded into the business database by `npm run tenant:load`: Brightline's, Cedar Ridge Supply's (with its own policies), a trial company's, and a test copy for Conformance Test Co. Read only. |
| `db/migrations/` | The business database: tables in third normal form with the company in every key, two roles, forced row-level security, the vector index (`npm run db:migrate`). |
| `eval/`, `exercises/` | The retrieval question set (`npm run eval:retrieval`), and the third normal form exercise (Lab 19, Task 3b). |
| `src/`, `tests/` | The TypeScript data models and CSV loader, with tests (`npm test`). |
| `py/` | The same models in Python, and the Python connector, with tests (`npm run test:py`). |
| `plugin/` | The Brightline AP plugin: skills and connectors, to the Agent Skills and Agent Plugins standards. No key anywhere. |
| `servers/` | `auth/` (the sign-in server: Better Auth on a Cloudflare Worker with D1), `ap-ts/` (the connector in TypeScript, a Worker), `ap-py/` (the Python connector's Worker entry), `hello/` and `hello-auth/` (practice servers). |
| `docs/` | The connector specification, the sign-in contract (`auth-spec.md`), acceptance prompts, the deploy runbook (`deploy.md`), the data contract (`data-spec.md`), Brightline's AP policies, and `chapter-18/` and `chapter-19/` (each chapter's concepts and field guide as text). |
| `scripts/` | Keys (`npm run keys`), the tenant scripts (sign-in and data), the database scripts, the conformance suite, the sign-in matrix, the data matrix, and the checks CI runs. |
| `ports/` | What each chapter's lab proved, with which agent. |

The checks: `npm test`, `npm run typecheck`, `npm run test:py`, `npm run check:py`. The connector: `npm run test:servers` and `npm run conformance`. The sign-in server: `npm run typecheck:auth` and `npm run test:auth`. With the local sign-in server running (`npm run dev:auth`) and its test people added (`npm run tenant:add`): `npm run matrix`. The database (with `.secrets/db.dev.env`, field guide F2): `npm run check:roles`, `npm run check:queries`, `npm run matrix:data` and `npm run eval:retrieval`. Deploy settings: `npm run check:deploy`. Every change is a pull request (`REVIEW.md`).

Setup: Node 22.19 or later (24 recommended), uv, then `npm ci`, `cd py && uv sync`, and `npm run keys`, which makes every local secret into files git ignores and prints none.

**Old numbers.** The folders and notes keep each chapter's number from before the book added a new Chapter 20: `docs/chapter-20/` and `ports/ch20.md` belong to Chapter 21, `docs/chapter-21/` and `ports/ch21.md` to Chapter 22, and `docs/chapter-22/`, `ports/ch22.md` and the tags `lab22-start` and `ch22` to Chapter 23.

## The agent loop (Chapter 21)

The AP worker's loop with nothing hidden, on two model APIs, in TypeScript and Python. Coding agents wrote it. Read `AGENTS.md`, then do Lab 21's Task 0: install, run the offline tests, put your keys in `.secrets/`, fill in the prices in `src/loop/config.json`, and choose a connector.

| Command | What it does |
| --- | --- |
| `npm ci`, then `cd py && uv sync --locked` | Install the pinned packages for both languages |
| `npm run typecheck`, `npm run typecheck:py` | Type-check the TypeScript, and the loop's Python |
| `npm run test:loop`, `npm run test:loop:py` | Run the loop's tests. They replay recorded responses: no network, no key, no cost |
| `npm run connector:practice` | Start the local practice connector on 127.0.0.1:8760. It reads its token from `.secrets/connector.env`. `PRACTICE_BROKEN=search_policy` makes that tool answer "try again" |
| `npm run token:test -- --person ana --company org_brightline` | Route A: sign Ana in on staging through the sign-in server's real pages, as Lab 18's sign-in matrix does, and write the connector's address and her token into `.secrets/connector.env`. It prints only the token's claims. A token lasts 10 minutes |
| `npm run ask -- --api claude\|openai\|open [--trace] [--quiet] [--cache] [--max-turns N] "question"` | One question through the loop, printing every request and response. `npm run ask:py` is the Python twin |
| `npm run break -- temperature\|forced-tool\|cut-signature\|bad-key` | Break one rule on purpose against the live API, and print the error. `npm run break:py` is the Python twin |
| `npm run stateful -- "question"` | The second API's loop, stateful, for comparison. `npm run stateful:py` is the Python twin |
| `npm run stream:demo -- "question"` | One streamed turn, event by event |

| Path | What |
| --- | --- |
| `tools/ap-tools.json` | The connector's four tools, once, in JSON Schema |
| `prompts/ap-worker.v1.md` | The worker's instructions |
| `src/loop/config.json` | Pinned models, prices (you fill these in), limits |
| `src/loop/claude.ts`, `openai.ts` | The loop on each API (TypeScript) |
| `py/brightline_ap/loop/claude_loop.py`, `openai_loop.py` | The loop on each API (Python) |
| `tests/fixtures/loop/` | Recorded responses, illustrative, not from a live run |

## The agent SDKs (Chapter 22)

The same AP worker on a tool runner and on two agent SDKs, in TypeScript and Python. Coding agents wrote it. Read the chapter's "Lab 22: getting ready" first, then `AGENTS.md`, then do Lab 22's Task 0. Lab 22 uses Lab 21's practice connector and data unchanged.

| Command | What it does |
| --- | --- |
| `npm ci`, then `cd py && uv sync --locked` | Install the pinned packages for both languages, the two agent SDKs included |
| `npm run typecheck:sdk`, `npm run typecheck:sdk:py` | Type-check the worker on the SDKs, in each language |
| `npm run test:sdk`, `npm run test:sdk:py` | Run the worker's offline tests: no model, no network, no key |
| `npm run sdk -- --sdk claude\|openai\|open\|runner [--max-turns N] [--budget USD] [--persist] [--resume ID] [--built-ins] [--trace] "question"` | One question to the worker, printing one line per message, then a summary line. `npm run sdk:py` is the Python twin |

| Path | What |
| --- | --- |
| `src/sdk/`, `py/brightline_ap/sdk/` | The worker on a tool runner and on both agent SDKs, and its rules (`policy.ts`, `policy.py`) |
| `scripts/sdk-ask.ts`, `py/brightline_ap/sdk_ask.py` | `npm run sdk` and `npm run sdk:py` |
| `tests/sdk.spec.ts`, `py/tests/test_sdk.py` | The worker's offline tests |
| `prompts/ap-worker-sdk.v1.md` | The worker's instructions |
| `docs/worker-spec.md`, `docs/sdk-map.md`, `ports/ch21.md` | The worker's portable specification, the mapping table you fill in, and your record |
| `docs/chapter-21/` | The chapter's concepts and its reference page, as text, for your coding agents to read |

## Hosted agents (Chapter 23)

Lab 23 hosts the AP worker on a platform that runs its loop, and builds Brightline's AP portal around it. At `lab22-start` this folder adds:

- `apps/portal/`: the portal's skeleton, a Cloudflare Worker whose routes answer 501 until the lab's tasks fill them in. Its offline tests: `npm run test:portal`, `npm run typecheck:portal`.
- `src/rules/cites.ts`: Lab 22's rule 2, in a file of its own, so the portal can use it. It also accepts a citation that names its folder, as `search_policy` returns it. `src/sdk/policy.ts` takes it from there.
- `data/companies.csv` and `data/test-people.csv`: every company's id and names, and the test people a test token may be made for.
- `skills/invoice-triage/`: Chapter 16's skill, copied unchanged from `plugin/skills/invoice-triage/`, for the worker as files. Change both together, or neither.
- A planted note on Cedar Ridge's vendor V102, added to its own note, for Task 8's injection check and the page check of row S7 (Task 12).
- `agents/`, `environments/` and `deployments/`: empty until the lab's tasks write them. `ports/` keeps the earlier chapters' notes, and Lab 23 adds `ports/ch22.md`.
- `docs/chapter-22/`: the chapter's concepts and field guide as text, for your agents.

Labs 21 and 22's offline tests still pass: `npm run test:loop` and `npm run test:sdk` (47 in TypeScript), and `npm run test:loop:py` and `npm run test:sdk:py` (35 in Python). So do the portal skeleton's: `npm run test:portal` (20).

### The reference end state (`ch23`)

This copy is Lab 23's reference end state: the files the lab's tasks write, built from the lab page with no key and **not yet run live**. `../README.md` lists each file, the page line it follows, every choice made, and what was not built. Its offline checks: `npm run agent:build -- --check`, `npm run check:agent-config`, `npm run test:hosted`, `npm run test:hosted:py`, `npm run typecheck:hosted:py`, `npm run test:portal`, `npm run typecheck:portal`, `npm run test:auth`.

## Evaluating the worker (Chapter 24)

Lab 24 builds the suite that speaks for Ana Morales on the answers she never reads: her golden set, checks by code, a judge measured against her marks, and six traces to name. Read the chapter's text in `docs/chapter-24/`, then `AGENTS.md`, then do Lab 24's Task 1. Today in the lab is Monday, April 12, 2027.

At `lab24-start` this folder adds:

| Path | What |
| --- | --- |
| `data/golden/cases.yaml`, `labels.csv`, `threshold.yaml` | The golden set: 40 cases, Ana's label for each, and the threshold, 39 of 40. Owned files. `data/golden/README.md` says what each column holds |
| `data/golden/invoices/` | The text of the 15 invoices the extraction cases read |
| `data/golden/marks.csv`, `data/golden/runs/` | Ana's marks, and the two recorded runs they are on. **Not recorded yet** |
| `src/extract/invoice-fields.ts`, `py/brightline_ap/extract/invoice_fields.py` | 14.5's invoice schema, for an invoice read from text. Task 2 adds three fields |
| `prompts/ap-worker.v2.md` | The worker's instructions, version 2: version 1 with one new line, to keep a rule's conditions. `agents/ap-worker.md` is built from it (`npm run agent:build`) |
| `prompts/ap-worker.weak.md` | The weakened prompt of Ana's second marked run. For the record only: nothing reads it |
| `tests/fixtures/eval/`, `judge/`, `broken-prompt/`, `new-case/`, `openai/` | Where the suite's recorded answers go. **Not recorded yet**, except the three bad judge replies in `judge/bad-replies/`, which were written by hand |
| `traces/failure-modes/` | Where Task 6's six traces go. **Not recorded yet** |
| `ports/ch24.md` | Your record: one line a task |
| `docs/chapter-24/` | The chapter's overview and concepts 24.1 to 24.10, as text for your coding agents |

**No run is recorded yet.** Every recording this lab replays needs a live run on a model API, and none has been made: no key was used to build this folder. Each place a recording goes has a `README.md` that says what it will hold. Nothing in them is scripted or written by hand, and no number that a run supplies is in any file. Until the recordings are in, a task's replay step has nothing to replay, and the suite says so.

**The worker in the recordings.** When they are made, the 25 answers come from Lab 22's SDK worker (`src/sdk/claude-agent.ts`) on the practice connector, with the instructions in `agents/ap-worker.md`. They do not come from the hosted worker, which no zip can ship. Only a live step uses your own hosted worker.

The offline tests at `lab24-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal`, `npm run typecheck:auth` | clean |
| `npm run test:hosted` | 32 |
| `npm run test:portal` | 50 |
| `npm run test:auth` | 30 |
| `npm run test:loop`, `npm run test:sdk` | 32 and 15 |
| `npm test` | 4 |
| `npm run agent:build -- --check`, `npm run check:agent-config` | up to date, 0 failed |
| `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 7, 22 and 13 |
| `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write the suite's own tests in Tasks 1 to 3. They then run with `npm run test:eval` and `npm run test:eval:py`.

**Old numbers.** `docs/chapter-24/` and `ports/ch24.md` use the book's own chapter number. So there is no `docs/chapter-23/`: Chapter 23's text stays in `docs/chapter-22/`.

### The reference end state (`ch24`)

This copy is Lab 24's reference end state: the files the lab's seven tasks write, built from the lab page with no key and **not yet run live**. `../README.md` lists each file, every choice made, and what a run must still supply.

| Command | What it does |
| --- | --- |
| `npm run eval` | The suite on replay: the recorded answers in `tests/fixtures/eval/`, with no model and no key. Until they are recorded it stops and says so (exit 2) |
| `npm run eval -- --run <folder>` | The suite on another run folder, such as `eval/runs/<commit>/` |
| `npm run eval -- --live` | Calls the models, stores the answers in `eval/runs/<commit>/`, then marks them. It asks first |
| `npm run eval:py` | The Python twin, on replay |
| `npm run judge -- calibrate`, `npm run judge -- measure` | The judge beside Ana's marks: on the 30 calibration answers, and once on the 10 held-out ones |
| `npm run test:eval`, `npm run test:eval:py`, `npm run test:promptfoo` | The suite's offline tests |

| Path | What |
| --- | --- |
| `src/eval/golden.ts`, `run.ts`, `judge.ts`, `py/brightline_ap/eval/` | The loader, the suite and the judge, in both languages |
| `src/extract/extract-invoice.ts`, `prompts/extract-invoice.v1.md` | The extraction step and its prompt |
| `apps/portal/src/extraction.ts` | The morning job's first step: each new invoice read into fields before the 7:10 session |
| `prompts/judge-rubric.md`, `src/eval/judge.config.json` | The rubric, and the judge's settings |
| `.github/workflows/eval.yml` | The suite on every pull request, as two required checks |
| `docs/judge-calibration.md`, `docs/failure-modes.md` | Blank until a run fills them |
| `ports/openai/promptfooconfig.yaml` | The port |

## Prompts and structured output (Chapter 25)

Lab 25 fixes the one case Lab 24 left red, with one change to one sentence and the whole suite behind it. Then it gives the reading of every extracted invoice to code: a schema the API holds, a check on each value, and three gates. Read the chapter's text in `docs/chapter-25/`, then `AGENTS.md`, then do Lab 25's setup step. Today in the lab is Monday, April 19, 2027.

At `lab25-start` this folder is the end of Lab 24, and it adds:

| Path | What |
| --- | --- |
| `data/invoices/new/` | INV-8340 from Midwest Packaging Co., in its new layout, and Ana's values for it. Owned files |
| `src/extract/due-date.ts`, `py/brightline_ap/extract/due_date.py` | The due-date code: the code your gates stand in front of. It raises on terms it does not know |
| `tests/fixtures/extract/` | This morning's answer for INV-8340, and the extraction's answers on your next two prompt versions. **Not recorded yet** |
| `tests/fixtures/revisions/broad-rewrite/` | Task 2's larger rewrite of the prompt, with its run. **Not recorded yet** |
| `tests/fixtures/output/` | Task 4's three fixtures. `refusal.json` is **scripted**, and says so. The other two are **not recorded yet** |
| `tests/fixtures/openai/extract/` | Task 5's fixtures. The decline and the cut answer are **scripted**, and say so. The 16 answers are **not recorded yet** |
| `ports/ch25.md` | Your record: one line a task |
| `docs/chapter-25/` | The chapter's overview and concepts 25.1 to 25.11, as text for your coding agents |

**No run is recorded yet.** No key was used to build this folder, here or in Lab 24. So the suite has nothing to replay: `npm run eval` stops and says so, and the setup step cannot yet show 40 of 41. Each place a recording goes has a `README.md` or a `note` that says what it will hold. Three fixtures were written by hand from the response shapes the two AI vendors document, because a decline cannot be asked for on demand: each says `"scripted": true`. No number that a run supplies is in any file.

**The extraction prompt** is `prompts/extract-invoice.v1.md`. You add `v2` in Task 1 and `v3` in Task 3, and `src/extract/extract-invoice.ts` names the version it loads, in one line.

The offline tests at `lab25-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal` | clean |
| `npm run test:eval` | 60 |
| `npm run test:hosted`, `npm run test:portal` | 32 and 54 |
| `npm run test:loop`, `npm run test:sdk` | 32 and 15 |
| `npm test`, `npm run test:auth`, `npm run test:promptfoo` | 4, 30 and 3 |
| `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 12, 7, 22 and 13 |
| `npm run check:py`, `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write this lab's own tests in Tasks 1, 3 and 4. They then run with `npm run test:output` and `npm run test:output:py`.

### The reference end state (`ch25`)

This copy is Lab 25's reference end state: the files the lab's five tasks write, built from the lab page with no key and **not yet run live**. `../README.md` lists every choice made, and what a run must still supply.

| Command | What it does |
| --- | --- |
| `npm run test:output`, `npm run test:output:py` | The extraction's own tests: the value checks, what is sent, `get_invoice` and the three gates. Two fixture tests are skipped until their recordings exist |
| `npm run test:port` | The OpenAI port's tests, from the fixtures in `tests/fixtures/openai/extract/` |
| `npm run eval` | The suite on replay. Until a run is recorded it stops and says so (exit 2) |
| `npm run eval -- --live --cases x14` | One case live. `--live` alone runs the whole suite: 32 extraction requests, two for each of the 16 invoices |
| `npm run schema:probe` | Task 3, step 3: one live request with the full schema, ranges included, to see the API's 400 |

| Path | What |
| --- | --- |
| `prompts/extract-invoice.v2.md`, `v3.md` | Version 2 changes one sentence of version 1. Version 3 no longer asks for JSON. `src/extract/extract-invoice.ts` names the version it loads |
| `schemas/invoice-extraction.schema.json` | The full schema, with 14.5's ranges. The code checks every answer against it |
| `src/extract/api-schema.ts` | Builds what is sent, with every range and length rule stripped |
| `src/extract/get-invoice.ts` | The strict tool, its result as one JSON string, and the check that it was called |
| `src/extract/validate.ts` | The five value checks, in 25.9's order |
| `src/extract/gates.ts` | The three gates: the stop reason, the schema, the values. The only way to the due-date code |
| `src/extract/json-schema.ts` | The code's own check of an answer against the full schema |
| `py/brightline_ap/extract/` | The Python twins |
| `apps/portal/src/extraction.ts`, `apps/portal/src/pages.ts` | The morning job through the gates, and the report's count by gate |
| `ports/openai/extract/` | The same extraction on OpenAI's Responses API, through the same gates and the same validator |
| `data/golden/` | 42 cases, with INV-8340 as `x16`, and a threshold that asks for every case |

## Context engineering for long-running agents (Chapter 26)

Lab 26 builds the check that Dave Kowalski's month-end review needed, reads from Friday's trace why the review drifted, gives the rule and the state of the work a home outside the window, and then cuts. Read the chapter's text in `docs/chapter-26/`, then `AGENTS.md`, then do Lab 26's setup step. Today in the lab is Monday, May 3, 2027, and the run you read is of Friday, April 30, 2027.

At `lab26-start` this folder is the end of Lab 25, and it adds:

| Path | What |
| --- | --- |
| `sessions/month-end.md` | The scripted session: Dave's request, word for word, and the same steps each time |
| `sessions/month-end.config.json` | The session's own limits: 80 turns, $1.00, the pinned model, and the summary's trigger, 50,000 input tokens. Its prices are empty until you fill them in |
| `sessions/month-end-tool-results.jsonl` | Every tool result of the scripted session, made by the practice connector's own code with no model call. Task 6 replays from it |
| `data-month-end/` | Brightline's AP data on Friday, April 30, 2027: 20 open invoices. `data/` is unchanged. Its `README.md` says what is proposed |
| `src/loop/session.ts`, `scripts/month-end.ts` | Your loop for a long session, as it ran on Friday: the Messages API's beta path, a summary by threshold, and a trace of every request. `npm run month-end` |
| `src/loop/session-trace.ts`, `scripts/replay.ts` | Reading a trace back with no model call: the request, the turns, tokens by part, what was removed. `npm run replay` |
| `traces/month-end-drift.jsonl` | Friday's run. **Not recorded yet, and not here.** See `traces/README.md` |
| `traces/hosted-month-end-events.jsonl` | A hosted session's events. **Scripted, not recorded**, and its first line says so |
| `tests/fixtures/compaction/empty-summary.json` | A response whose summary block has no content. **Scripted**, and it says so |
| `ports/ch26.md` | Your record: one line a task |
| `docs/chapter-26/` | The chapter's overview and concepts 26.1 to 26.8, as text for your coding agents |

**No run is recorded yet.** No key was used to build this folder. So `npm run replay -- traces/month-end-drift.jsonl` stops with exit 2 and says there is no recorded run, and the setup step and Tasks 1 and 2 cannot yet read Friday's run. Two files were written by script because the story needs what cannot be asked for on demand, and each says `"scripted": true`: the hosted events, and the empty summary. No number that a run supplies is in any file.

**The session's commands.**

| Command | What it does |
| --- | --- |
| `npm run connector:month-end` | The practice connector on `data-month-end/`, at `http://127.0.0.1:8761/mcp`. The same four tools |
| `npm run replay -- <trace> [--parts 1,30] [--removals]` | Reads a trace back. No key, no network |
| `npm run month-end -- [--out traces/<name>.jsonl] [--yes]` | One live session on your own loop. Without `--yes` it prints the budget and sends nothing |
| `npm run test:session` | The session's offline tests |

**The worker's instructions.** One file holds the worker's rules: the newest `prompts/ap-worker.v<N>.md`, which is `v2` at the start. The session runs on it without its date sentence, because the session's first message gives the day. `agents/ap-worker.md` is built from the same file by `npm run agent:build`.

**The trigger.** The summary's trigger for this session is in `sessions/month-end.config.json`: 50,000 input tokens, the lowest the API takes. `find_vendor` returns the AP team's note on the vendor, and in `data-month-end/` each note is long, so the tool results reach the trigger before the review ends.

The offline tests at `lab26-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal` | clean |
| `npm run test:session` | 15 |
| `npm run test:output`, `npm run test:port` | 62 with 3 skipped, and 10 with 1 skipped |
| `npm run test:eval`, `npm run test:hosted`, `npm run test:portal` | 61, 32 and 55 |
| `npm run test:loop`, `npm run test:sdk` | 32 and 15 |
| `npm test`, `npm run test:auth`, `npm run test:promptfoo` | 4, 30 and 3 |
| `npm run test:output:py`, `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 12 with 2 skipped, 11, 7, 22 and 13 |
| `npm run check:py`, `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write this lab's own tests in Tasks 1 to 5. Add each new test file to `test:session` in `package.json`.

### What Lab 26 added

| Path | What |
| --- | --- |
| `src/hosted/check-triage.ts` | `checkReview()`: the review's check, beside the morning triage's. Plain code. It fails an open invoice with no entry, a problem with no `(file.md:N)`, and a line `search_policy` did not return in the run |
| `scripts/check-review.ts` | `npm run check:review -- <trace>`: the check on a run, with the turn each invoice was decided at. `--review <file>` checks a review a coding agent wrote from the kit's tool results |
| `tests/fixtures/review/` | Three fixtures made from the lab's data, by script |
| `prompts/ap-worker.v3.md`, `v4.md` | The worker's instructions: `v3` adds "every invoice that a review calls a problem carries its own policy line", and `v4` adds the progress file's two lines. `agents/ap-worker.md` is built from `v4` |
| `src/loop/memory.ts` | The memory tool's handler. `/memories` is `data/memory/<company>/<person>/`, and a path outside it is refused |
| `py/brightline_ap/practice_connector.py`, `tools/ap-tools.json` | `find_vendor` takes an optional `fields`. With none, it answers as before |
| `sessions/month-end.config.json` | The session's settings now hold the memory folder's owner, the clearing, the summary's instructions and what follows a summary |
| `prompts/month-end-summary.v1.md` | The summary's instructions |
| `src/loop/compaction.ts` | One summary on demand, in a request of its own, and the swap in your own copy |
| `src/sdk/vendor-lookup.ts`, `src/sdk/month-end.ts`, `prompts/ap-worker.subagent.md` | The month-end review on the SDK worker, and the `vendor-lookup` subagent, whose own prompt carries its rules |

`npm run test:session` runs this lab's tests: the session and its trace, the review's check, the memory handler, the summaries and the clearing, and the cut at the tool. `npm run test:sdk` now runs the subagent's tests too.

**Not run live.** No session of this lab has been run with a model. The trigger of the clearing and its minimum to clear, in `sessions/month-end.config.json`, are proposals until a run sets them.

## Agent architecture (Chapter 27)

Lab 27 writes down who decides each step of Dave Kowalski's month-end review, builds the review twice, as a workflow and as an orchestrator with subagents, measures both, and finds three faults from their traces alone. Read the chapter's text in `docs/chapter-27/`, then `AGENTS.md`, then do Lab 27's setup step. Today in the lab is Wednesday, May 5, 2027, 9:15 a.m.

**Dave's three needs for the review.** He gave them in three sentences, one for each of the exam guide's tests (27.1). They fill three columns of `docs/architecture.md`.

1. **The requirement.** Every open invoice gets a decision, with the policy line for each problem.
2. **The error tolerance.** The review may flag an invoice that is fine, and it may never skip one.
3. **The audit need.** For any invoice, show which steps ran, in what order and on which values, and show that the same invoice would go through the same steps next month.

**Who asks.** Monday's review passed its check. Now Brightline's outside auditors ask, through Dave, about one invoice: which steps led the review to call it "a problem", and would it go through the same steps next month?

**The invoice the auditors ask about** is INV-8342. TODO(editor): the book has not chosen it yet (the facts file, O27.2). It is the kit builders' proposal: an invoice from Lakefront Labels Inc. for $1,940.00, over its purchase order, PO-7016, by $140.00.

**The unusual vendor's invoice** is INV-8344, in `data-unusual-vendor/`. Its vendor id, `V011`, is not in Brightline's vendor list. TODO(editor): the book has not chosen the unusual vendor yet (the facts file, O27.1), so this one is a proposal, and `data-unusual-vendor/README.md` says what is proposed. To run a build on it, start its connector in one terminal and pass its address in another:

```text
npm run connector:unusual
npm run month-end:workflow -- --connector http://127.0.0.1:8762/mcp --out traces/workflow-unusual.jsonl
npm run month-end:orchestrator -- --connector http://127.0.0.1:8762/mcp --out traces/orchestrator-unusual.jsonl
```

Each prints its limits and sends nothing until you add `--yes`. A result that code would not accept is marked `needs_review`. It waits for Ana Morales and is never posted as done.

At `lab27-start` this folder is the end of Lab 26, and it adds:

| Path | What |
| --- | --- |
| `docs/architecture.md` | The table, empty: one row a step, then four rows for the whole run. An owned file |
| `src/trace/run-trace.ts` | A run as spans: one line a call, with who started it, its input and its result. Both builds, Monday's run and the port write this format, and `npm run replay` reads it |
| `src/workflows/month-end.ts`, `scripts/month-end-workflow.ts` | The workflow's stub, with empty steps, and its runner: `npm run month-end:workflow` |
| `src/agents/month-end-orchestrator.ts`, `scripts/month-end-orchestrator.ts` | The orchestrator's stub, with `settingSources` empty and nothing else, and its runner: `npm run month-end:orchestrator` |
| `traces/month-end-pass.jsonl` | Monday's passing run, with `vendor-lookup`. **Not recorded yet, and not here.** See `traces/README.md` |
| `traces/broken/` | Three broken traces. **Not recorded yet.** The folder holds a README |
| `data-unusual-vendor/` | One invoice that no branch covers. A proposal |
| `ports/openai/month_end/` | Where Task 4's port goes, with the kit's replay model for the OpenAI Agents SDK |
| `tests/fixtures/openai/month-end/` | Task 4's fixtures. **Not recorded yet.** A README and a manifest |
| `ports/ch27.md` | Your record: one line a task |
| `docs/chapter-27/` | The chapter's overview and concepts 27.1 to 27.7, as text for your coding agents |

It also changes three of Lab 26's scripts, so one replay and one check read every run: `scripts/replay.ts` and `scripts/check-review.ts` read a run as spans too, and `scripts/sdk-month-end.ts` takes `--out` and writes one.

**No run is recorded yet.** No key was used to build this folder. So `npm run replay -- traces/month-end-pass.jsonl` stops with exit 2 and says there is no recorded run, and the setup step and Task 1 cannot yet read Monday's run. Task 3 cannot read its three traces, and Task 4 has no fixture. Nothing in this lab's files stands in for a run.

**The commands.**

| Command | What it does |
| --- | --- |
| `npm run replay -- <trace> [--spans] [--end] [--span N] [--first-request <call id>]` | Reads a run back. No key, no network |
| `npm run check:review -- <trace>` | The review check, on any run |
| `npm run month-end:workflow -- [--out traces/<name>.jsonl] [--connector <address>] [--yes]` | One live run of your workflow, then the check |
| `npm run month-end:orchestrator -- [--out traces/<name>.jsonl] [--connector <address>] [--yes]` | One live run of your orchestrator, then the check |
| `npm run month-end:sdk -- --subagent --out traces/<name>.jsonl --yes` | Lab 26's SDK worker, as it ran on Monday, now with a trace |
| `npm run connector:unusual` | The practice connector on `data-unusual-vendor/`, at `http://127.0.0.1:8762/mcp` |
| `npm run test:architecture` | This lab's offline tests |
| `npm run test:port:py` | The tests in `ports/openai/month_end/` |

The offline tests at `lab27-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal` | clean |
| `npm run test:architecture` | 12 |
| `npm run test:port:py` | 2 |
| `npm run test:session`, `npm run test:sdk` | 45 and 20 |
| `npm run test:output`, `npm run test:port` | 62 with 3 skipped, and 10 with 1 skipped |
| `npm run test:eval`, `npm run test:hosted`, `npm run test:portal`, `npm run test:loop` | 61, 32, 55 and 32 |
| `npm test`, `npm run test:auth`, `npm run test:promptfoo` | 4, 30 and 3 |
| `npm run test:output:py`, `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 12 with 2 skipped, 11, 7, 22 and 13 |
| `npm run check:py`, `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write this lab's own tests in Tasks 1 and 3. Add each new test file to `test:architecture` in `package.json`.

### What Lab 27 added

| Path | What |
| --- | --- |
| `docs/architecture.md` | The table: the workflow's column, and the four run rows. The reference build's copy says what waits for a run |
| `src/workflows/month-end.ts` | The review as a workflow. Code lists the invoices, takes each in the order of its number, makes the two lookups and chooses the branch. The model finds the policy line and decides, in one conversation for one invoice, with `search_policy` as its only tool and 4 model calls at most. An invoice no branch covers is `needs_review`, with no model call |
| `prompts/month-end-judge.v1.md`, `month-end-judge-no-po.v1.md` | The model's step, one prompt for each branch |
| `src/agents/month-end-orchestrator.ts` | The review as an orchestrator on the Claude Agent SDK: three subagents and `ORCHESTRATOR_LIMITS`. Each limit is one line |
| `prompts/month-end-orchestrator.v1.md` | The two lines the orchestrator's instructions add. They say to wait for a report. They do not say when to use a subagent |
| `prompts/subagent-vendor-lookup.v1.md`, `subagent-po-lookup.v1.md`, `subagent-policy-search.v1.md` | Each subagent's own prompt. `vendor-lookup`'s is Lab 26's, word for word, moved to a file so the port reads the same words |
| `tests/workflow.spec.ts`, `tests/orchestrator.spec.ts`, `tests/run-rows.spec.ts` | The builds' tests, and one test for each of Task 3's three faults |
| `ports/openai/month_end/orchestrator.py`, `run_fixture.py`, `test_orchestrator.py` | Task 4's port: one manager, each specialist as a tool, and `max_turns` passed on every run. `npm run port:month-end` runs it on a fixture |

`npm run test:architecture` runs this lab's tests, and `npm run test:port:py` the port's.

**Not run live.** No run of this lab has been made with a model. Every limit's value is the reference build's proposal until a run says it is enough. Whether `disallowedTools: ["Agent(fork)"]` denies a fork, whether the orchestrator waits for each report, and whether a subagent's turns count against the parent's limit are each read from a recorded run, and none is recorded.

## Agent architecture: the review's two builds

The month-end review has two builds, and `docs/architecture.md` says who decides each step in each.

- **The workflow.** `npm run month-end:workflow`. Its order is code, so the same invoice goes through the same steps each month. Its price is every case no branch covers: such an invoice is `needs_review`, and it waits for Ana Morales.
- **The orchestrator.** `npm run month-end:orchestrator`. The model decides the split and writes each brief. Code holds the list of subagents and the limits.
- **One trace format.** Both builds, Lab 26's SDK worker and the port write a run as spans (`src/trace/run-trace.ts`). `npm run replay -- <trace>` reads any of them, and `npm run check:review -- <trace>` runs the same check on each.
- **The port is practice.** `ports/openai/month_end/` runs on fixtures only, and nothing deploys it.
