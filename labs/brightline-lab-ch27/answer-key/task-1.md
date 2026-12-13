# Lab 27, Task 1: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 27 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch27/build_lab27.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch27.md`.

**Your prediction, if it matched:** the model. The instructions asked for every open invoice, and no line of code made it happen.

**What good looks like:** in Monday's column, the model decided every step but the check. Each was a tool call it chose, or its own choice of which invoice to take next. Your workflow column gives code the steps that are known before the run: listing the invoices, taking the next one, and the two lookups by id. The model keeps the step of finding the policy line and deciding, with `search_policy` as its only tool, a turn limit and the review check. The table has six columns, with "who decides" written three times, and four run rows under the steps. The workflow's spans show your code's calls in the order your code fixed. The orchestrator's trace shows a split that you did not write: the model chose when to start a subagent and what to tell it. The built-in subagent is off and forks are denied, so the list of subagents is yours. Both runs pass the check, under $1.00 each.

**Today.** Monday's run, `traces/month-end-pass.jsonl`, is **not recorded yet** and is not in the kit, so step 1 of the first prompt and Monday's column wait: `npm run replay -- traces/month-end-pass.jsonl` stops with exit 2. Steps 2 to 6 of the first prompt, and steps 1 and 2 of the second, need no run. The two live runs (the first prompt's step 7, the second's step 3) need your key.

**Checks.**

1. Monday's column: every step but the check says "the model", and each names its span: a tool call the model chose (`started_by: "model"`), or the model's own choice of the next invoice. Only the check says "code". The span numbers: TODO(run).
2. The workflow's column was filled from your answers, before `src/workflows/month-end.ts` changed. The git history shows the table's commit, or its approved diff, before the code's.
3. Code holds listing the open invoices (every page), taking the next invoice, `find_vendor` by the vendor id and `get_purchase_order` by the invoice number. The model keeps finding the policy line and deciding, with `search_policy` as its only tool, a turn limit of your own, and the review check after it.
4. The table has six columns, "who decides" written three times in each step row (Monday's run, the workflow, the orchestrator), and the four run rows: when the run stops, what a helper sees, whose notes the run may read, what stays in the window. A row you added by splitting a step is welcome.
5. An invoice that no branch of your code covers is marked `needs_review`, with no model call, and its reason says it waits for Ana Morales. TODO(editor): who receives `needs_review` is the lead's default, Ana Morales (decision E13).
6. Every call to the connector and to the model writes one span, with `recorder.tool()` or `recorder.model()`. A search the model chose inside its step is a span with `started_by: "model"`.
7. The workflow's live run: its spans in the order your code fixed, the number of requests, the review check's result and the cost, under $1.00. TODO(run). The data holds 20 open invoices on April 30, on two pages of 10. TODO(editor): those invoices are Lab 26's proposal (the facts file, O26.1).
8. The orchestrator's options: `settingSources: []`, a list of subagent definitions with `vendor-lookup` among them, each other subagent with a description, its own prompt and only the tools its step needs. Its instructions say nothing about when to use a subagent, or how many.
9. Each limit is one line of code you can point to: a turn limit (`maxTurns`), the $1.00 budget (`maxBudgetUsd`), how deep subagents may go (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`), how many may run at once (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`), the built-in subagent off (`CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS=1`), and forks denied (a deny rule for `Agent(fork)`). Each value is yours.
10. The orchestrator's live run passes the check, under $1.00. Its trace marks each step that ran inside a subagent by the id of the parent's call that started it, and shows each brief word for word. Turns, cost and the briefs: TODO(run).
11. What the run showed about waiting: did the orchestrator write a decision before a subagent's report came back? TODO(run). The SDK's page says a subagent runs in the background by default and that you can ask for a wait in the prompt.
12. What the run showed about turn limits: did a subagent's turns count against the orchestrator's limit? TODO(run). No page of the SDK says.
13. The orchestrator's column was filled from its trace, and its four run rows from your limits, as a diff you approved.
14. `ports/ch27.md` has your prediction, and each build's check result and cost.

**Never a deduction:** a different split of a step into more rows, a different set of subagents besides `vendor-lookup`, different limit values, and the readings of Monday's run left for the day it is recorded, as long as `ports/ch27.md` says so.
