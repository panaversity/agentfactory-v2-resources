# The month-end review: who decides each step

This file is the review's architecture, written as a table (27.1). It is an owned file: an agent proposes a change as a diff and waits, and only you approve it. Fill it in the order Lab 27 gives. The column for Monday's run comes from its trace. The workflow's column is filled before the workflow is built. The orchestrator's column is filled from its trace, after it runs.

Dave Kowalski's three needs for the review are in `README.md`, under "Agent architecture (Chapter 27)". They fill the three test columns.

**This copy is the reference build's. No run of this lab is recorded, so nothing in it comes from a trace.** The workflow's column is the reference build's own choice, and its code matches it. Monday's column and the orchestrator's column, and every result of a run, wait for the recorded runs: each says TODO(run). A reader's own table will differ in its words, and may differ in its split.

## The steps

One row for each step. The table has six columns: the step, the guide's three tests, who decides, and what code still holds for a step the model keeps. "Who decides" is written three times in each row, once for each design: code, the model or a person. Where a step is both known before the run and dependent on what is found, split it and add the rows.

| Step | Business requirements: known before the run, or does it change with what the worker finds? | Error tolerance: what does a wrong choice cost, and what would catch it? | Audit constraints: the same path every time, or is a record enough? | Who decides | For a step the model keeps: its stop, its boundary, its check |
| --- | --- | --- | --- | --- | --- |
| List the open invoices | Known. Every review starts with every open invoice | A skipped invoice, which Dave never accepts. The review check catches it: an open invoice with no entry fails | The same path every time | Monday's run: TODO(run) <br>The workflow: code <br>The orchestrator: TODO(run) | |
| Take the next invoice | Known. Every open invoice, one at a time, in the order of the numbers | A skipped invoice. The check catches it | The same path every time | Monday's run: TODO(run) <br>The workflow: code <br>The orchestrator: TODO(run) | |
| Look up the vendor | Known. The vendor's id is on the invoice | A wrong vendor's terms. The lookup is by id, so only a wrong id can cause it | The same path every time | Monday's run: TODO(run) <br>The workflow: code <br>The orchestrator: TODO(run) | |
| Look up the purchase order | Known. The lookup is by the invoice's number | A missed purchase order. The lookup is by number, and "no purchase order" is the tool's own answer | The same path every time | Monday's run: TODO(run) <br>The workflow: code <br>The orchestrator: TODO(run) | |
| Choose the branch (a row the split added) | Known. Two branches: the invoice has a purchase order, or it has none | An invoice sent to the wrong prompt. Code reads the lookups' own results. An invoice with neither result goes to no branch, and is marked `needs_review` for Ana Morales | The same path every time | Monday's run: no such step <br>The workflow: code, then a person for `needs_review` <br>The orchestrator: TODO(run) | |
| Find the policy line | It changes with what the worker finds: which rule applies depends on the amounts and the vendor | A wrong line. The check catches a line that no search returned. It does not catch a real line that is the wrong rule | A record is enough | Monday's run: TODO(run) <br>The workflow: the model <br>The orchestrator: TODO(run) | Stop: 4 model calls for one invoice. Boundary: `search_policy` and no other tool. Check: the review check |
| Decide | It changes with what the worker finds | A wrong decision. Dave accepts an invoice flagged in error. The check catches a problem with no line | A record is enough | Monday's run: TODO(run) <br>The workflow: the model <br>The orchestrator: TODO(run) | The same conversation as the row above: the same stop, boundary and check. An answer that is not the JSON the step asks for is `needs_review` |
| Write the decision | Known. One entry for each invoice | A lost entry. The check catches it | The same path every time | Monday's run: TODO(run) <br>The workflow: code <br>The orchestrator: TODO(run) | |
| Check | Known. The review check, after the last invoice | A review posted unchecked | The same path every time | Monday's run: code <br>The workflow: code <br>The orchestrator: code | |

## The whole run

Four rows for the whole run. Each has an owner and a value in each build. A row with no owner is one that the model, or a product's default, decides.

| Run row | The workflow: owner and value | The orchestrator: owner and value | A fault this row had in a trace, and the pattern that corrects it (Task 3) |
| --- | --- | --- | --- |
| When the run stops | Code. 80 requests to the model, $1.00 and 1,800 seconds for the run, from `sessions/month-end.config.json`. 4 model calls for one invoice | Code. 60 turns and $1.00 (`ORCHESTRATOR_LIMITS`), and 6 turns for each subagent. Whether a subagent's turns count against the 60: TODO(run) | TODO(run): the first trace. The pattern: tool-use loop termination |
| What a helper sees | Code. The model's step gets one message: this invoice and its two lookup results. Nothing from another invoice | Code holds the limits: forks denied, the built-in subagent off, one level deep, two at once, no settings file. The model writes each brief | TODO(run): the second trace. The pattern: subagent isolation |
| Whose notes the run may read | Code. The workflow has no memory tool, so it reads no notes | Code. The memory handler serves one folder, for one person at one company | TODO(run): the third trace. The pattern: memory, with one store for each person and company |
| What stays in the window | Code. Each invoice's conversation starts new, with at most 4 model calls | The harness and the model. The parent's window holds each report, not each lookup. Nothing is cleared or summarized by this build's code | |

## What two runs of each build showed (Task 2)

For each step, did it run in the same place in both runs of the build?

| Step | The workflow, two runs | The orchestrator, two runs |
| --- | --- | --- |
| List the open invoices | TODO(run) | TODO(run) |
| Take the next invoice | TODO(run) | TODO(run) |
| Look up the vendor | TODO(run) | TODO(run) |
| Look up the purchase order | TODO(run) | TODO(run) |
| Find the policy line | TODO(run) | TODO(run) |
| Decide | TODO(run) | TODO(run) |
| Write the decision | TODO(run) | TODO(run) |
| Check | TODO(run) | TODO(run) |

- The workflow: the check's result, the unusual vendor's result, and the cost of each run: TODO(run). Offline, with a stand-in for the model, the workflow marks the unusual vendor's invoice `needs_review` with no model call (`tests/workflow.spec.ts`).
- The orchestrator: the check's result, the unusual vendor's result, and the cost of each run: TODO(run)

## Could code hold this row in one hosted session? (Task 2)

| Row | Could your code hold it if the review ran as one hosted session? | The sentence of 27.5 that says so |
| --- | --- | --- |
| List, take the next invoice, the two lookups, the branch, write the decision | No. Inside one session the model picks every next step | "On a hosted runtime, only the decisions between sessions. On your own runtime, the decisions between the model's calls as well." |
| Find the policy line, decide | The model keeps them in either place | The same sentence |
| Check | Yes. Code runs it on the session's events, after the session | The same sentence |

The reference build fills this table from 27.5's text. The reader fills it from their own table.

## The choice, and its price

- My choice between the two builds: TODO(run). The reference build makes no choice, because the choice rests on the four runs.
- Its price, in my own words: TODO(run)
