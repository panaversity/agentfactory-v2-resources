# Brightline AP worker (Lab 32), spec

Fill in each section yourself in Task 1. Keep it short: one page.

## Job
<!-- What the worker does, for whom, in two or three sentences. -->

## Model
<!-- Which model, set where. Tool code never names a model. -->

## Tools
| Tool             | Changes the outside? | Replay | Notes |
| ---------------- | -------------------- | ------ | ----- |
| lookup_invoice   |                      |        |       |
| request_approval |                      |        |       |
| post_invoice     |                      |        |       |

## Approval
<!-- Who answers, how long the worker waits, what happens on a rejection and on no answer. -->

## Failure tests (written first)
1. Killed right after post_invoice calls the ledger: ...
2. Runtime restarted while waiting for approval: ...
3. Rejected: ...
