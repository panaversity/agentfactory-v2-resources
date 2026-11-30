# Month-end reconciliation, release 34.1

## Job
Once a month, for each client company, match the month's supplier invoices to purchase
orders, write an exception report, get it reviewed, and publish it. The AP worker starts
it and reports on it; a Workflow runs it.

## Steps
| # | Step                                         | Changes the outside? | Retry rule                                  | Key |
| - | -------------------------------------------- | -------------------- | ------------------------------------------- | --- |
| 1 | Fetch the month's supplier invoices          | No                   | 5 times, with backoff                       | |
| 2 | Fetch the related purchase orders            | No                   | 5 times, with backoff                       | |
| 3 | Clean the records                            | No                   | 3 times                                     | |
| 4 | Match invoices to purchase orders by rule    | No                   | 3 times                                     | |
| 5 | Ask the model about unclear cases only       | No (spends budget)   | 2 times, then "needs a person"              | reservation ID |
| 6 | Write the exception report, with its hash    | No                   | 3 times                                     | |
| 7 | Ask for review: a signed, single-use link    | Yes: a link is sent  | 3 times                                     | token ID |
| 8 | Wait for the review, up to 7 days            | No                   | no retry: wait, then escalate               | |
| 9 | Publish the approved report                  | Yes                  | 5 times                                     | processId:publish |
| 10| Tell the worker the result                   | Yes: a message       | 5 times                                     | processId:result |

Starting it: process ID recon-{client}-{month}, made from the request. Letters, digits and '-' only.
The start is recorded through an outbox row keyed recon-{client}-{month}:started.

## Model step
Same model setting as the worker. Budget $0.50 per reconciliation; every call reserves from
the worker's coordinator first. When the budget is used up, the rest are "needs a person".

## Review
- Reviewer from the role contract (today: ana.morales for both clients).
- Five checks after the wait: who (signed token), allowed (role contract), exactly what
  (report hash), still valid (not expired, used once), not revoked.
- No review in 7 days (5 working days): escalate to the AP manager's manager; publish nothing.
- A rejection ends the run with the reviewer's reason, and the worker is told.

## Web events
Check the signature; queue with the event ID; reply at once. The consumer accepts each event ID
once and routes the invoice to its conversation with the event ID as the operation ID.
While the worker is revoked, events are held.

## Six guarantees (34.7)
One budget across all conversations; one payment run per supplier at a time (locks with expiry);
one active release (compare and swap); one flag that stops everything; one record of each process;
one coordinator per worker.

## Failure tests (written first)
1. A step fails twice and then succeeds: the run carries on from that step, not from step 1.
2. The run is interrupted during step 4: it resumes at step 4; steps 1 to 3 do not run again.
3. The reviewer rejects the report: nothing is published, the worker is told why, the run ends as rejected.
4. No review in 5 working days: the run escalates and does not publish.
5. Step 9 runs twice: the report is published once.
6. The worker is revoked while the run waits for review: the run stops before step 9.
7. The model step uses up its budget: remaining unclear cases are marked "needs a person".
