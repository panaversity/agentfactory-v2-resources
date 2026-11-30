# Brightline AP worker (Lab 32), spec

## Job
Read one supplier invoice, ask Ana Morales (AP manager) to approve the payment,
and post the approved invoice to the ledger. One conversation per invoice.

## Model
Claude Haiku 5.5, set only in the MODEL setting. No model name in tool code.

## Tools
| Tool             | Changes the outside? | Replay           | Notes                          |
| ---------------- | -------------------- | ---------------- | ------------------------------ |
| lookup_invoice   | No                   | safe             | Reads only                     |
| request_approval | No (waits)           | safe             | Parks until answer or deadline |
| post_invoice     | Yes: ledger          | safe, with a key | Key saved before the call      |

## Approval
- Every invoice in this lab needs Ana's approval.
- Wait up to 3 days. After that: no payment.
- A rejection is a normal result for the model, not an error.

## Failure tests (written first)
1. Killed right after post_invoice calls the ledger: posted exactly once, and the run finishes.
2. Runtime restarted while waiting for approval: still waiting, and the approval still works.
3. Rejected: the model gets the rejection as a result and replies "Not posted".
