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
