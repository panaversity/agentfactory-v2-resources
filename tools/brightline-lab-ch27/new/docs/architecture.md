# The month-end review: who decides each step

This file is the review's architecture, written as a table (27.1). It is an owned file: an agent proposes a change as a diff and waits, and only you approve it. Fill it in the order Lab 27 gives. The column for Monday's run comes from its trace. The workflow's column is filled before the workflow is built. The orchestrator's column is filled from its trace, after it runs.

Dave Kowalski's three needs for the review are in `README.md`, under "Agent architecture (Chapter 27)". They fill the three test columns.

## The steps

One row for each step. The table has six columns: the step, the guide's three tests, who decides, and what code still holds for a step the model keeps. "Who decides" is written three times in each row, once for each design: code, the model or a person. Where a step is both known before the run and dependent on what is found, split it and add the rows.

| Step | Business requirements: known before the run, or does it change with what the worker finds? | Error tolerance: what does a wrong choice cost, and what would catch it? | Audit constraints: the same path every time, or is a record enough? | Who decides | For a step the model keeps: its stop, its boundary, its check |
| --- | --- | --- | --- | --- | --- |
| List the open invoices | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |
| Take the next invoice | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |
| Look up the vendor | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |
| Look up the purchase order | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |
| Find the policy line | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |
| Decide | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |
| Write the decision | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |
| Check | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |

## The whole run

Four rows for the whole run. Each has an owner and a value in each build. A row with no owner is one that the model, or a product's default, decides.

| Run row | The workflow: owner and value | The orchestrator: owner and value | A fault this row had in a trace, and the pattern that corrects it (Task 3) |
| --- | --- | --- | --- |
| When the run stops | | | |
| What a helper sees | | | |
| Whose notes the run may read | | | |
| What stays in the window | | | |

## What two runs of each build showed (Task 2)

For each step, did it run in the same place in both runs of the build?

| Step | The workflow, two runs | The orchestrator, two runs |
| --- | --- | --- |
| List the open invoices | | |
| Take the next invoice | | |
| Look up the vendor | | |
| Look up the purchase order | | |
| Find the policy line | | |
| Decide | | |
| Write the decision | | |
| Check | | |

- The workflow: the check's result, the unusual vendor's result, and the cost of each run:
- The orchestrator: the check's result, the unusual vendor's result, and the cost of each run:

## Could code hold this row in one hosted session? (Task 2)

| Row | Could your code hold it if the review ran as one hosted session? | The sentence of 27.5 that says so |
| --- | --- | --- |

## The choice, and its price

- My choice between the two builds:
- Its price, in my own words:
