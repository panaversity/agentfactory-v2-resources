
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
