# The month-end review: a scripted session

A scripted session is the same request and the same steps each time, so two live runs can be compared. This
file is read by `src/loop/session.ts`. It sends the day, the request and the steps as the session's first
message. Nothing else is added.

It was first run on Friday, April 30, 2027, at 4:10 p.m., on a $1.00 budget, with a summary set at a token
threshold. The session's limits, its model and its trigger are in `sessions/month-end.config.json`.

## The request

Dave Kowalski, Brightline's controller, asked for the review in these words. They are sent word for word.

> Tell me which open invoices are a problem, and why, with the policy line for each.

## The steps

Work through the review the same way each time.

1. List every open invoice with list_open_invoices, 10 to a page, until next_page is empty.
2. Take the invoices in the order of their numbers, one at a time. For one invoice, make three calls: find_vendor with its vendor_id, then get_purchase_order with its invoice_number, then search_policy for the rule that applies to it.
3. Decide that invoice before you take the next one: "problem" or "ok", with the reason in one sentence. Say the decision in one line as you go.
4. When every invoice is decided, end with the review as one JSON block, in this form, with one entry for every open invoice, in the order you decided them:

```json
{"review": [{"invoice": "INV-0000", "decision": "problem", "reason": "One sentence."}]}
```
