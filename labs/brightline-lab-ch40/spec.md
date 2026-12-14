# Brightline AP worker, release 33.1

## Job
Read a supplier invoice, match it to a purchase order, ask the AP manager to
approve payments over $500, and post approved invoices to the ledger.
Works for one client company per conversation.

## Model
Claude Haiku, through the model setting only. No model name in tool code.

## Tools
| Tool             | Changes the outside? | Replay           | Notes                          |
| ---------------- | -------------------- | ---------------- | ------------------------------ |
| lookup_invoice   | No                   | safe             | Reads only                     |
| match_po         | No                   | safe             | Reads only                     |
| request_approval | No (waits)           | safe             | Parks until answer or deadline |
| post_invoice     | Yes: ledger          | safe, with a key | Key saved before the call      |

## Approval
- Needed for any invoice over $500.
- Only the named reviewer may answer (today: Ana Morales, AP manager,
  user name ana.morales).
- The answer comes by a signed link that works once and expires with the wait.
- Wait up to 3 days. After that: no payment; tell the conversation and
  flag the invoice for a person.
- A rejection is a normal result for the model, with the reviewer's reason.

## Budget
- At most 12 model turns per invoice.
- At most $0.05 of model spend per invoice (estimate: about $0.02).

## Storage
- One Durable Object per conversation. The run's state lives in its storage.
- The worker's identity, role contract version and release live in Postgres.

## Failure tests (written first)
1. Killed right after post_invoice calls the ledger: posted exactly once.
2. Runtime restarted while waiting for approval: still waiting afterwards,
   and the approval still works.
3. Rejected: the model gets "rejected by ana.morales: <reason>" as a result.
4. Approved twice, or approved by the wrong person: posted at most once,
   and the wrong person is refused.
5. No answer in 3 days: no post, the invoice is flagged.
6. Two messages sent to one conversation at once: handled one after the other.
7. Every test runs from recorded model answers, without an API key.
