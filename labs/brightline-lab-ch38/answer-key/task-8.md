# Task 8. The pay switch (extension)

`solution/src/bricks/commerce.ts` and the `pay_switch` and `payments` tables in `solution/migrations/0008_bricks.sql`.

**Turning the switch on.** `setPaySwitch` with a bare name ("ana.morales") is refused. Turning the switch on is itself an action a person approves: the kit signs `switchOn.evidence` for the action `set_pay_switch` with state `on`, and `setPaySwitch` passes it to Task 6's `checkApproval`. Turning it off needs no approval, because off is always safe.

| Request | Switch off | Switch on | Why, with the switch on |
| --- | --- | --- | --- |
| pay-L2101, $1,500 to Karachi Mills | refused | paid | Covered by the mandate; today's total $1,500 |
| pay-L2102, $1,500 to Ravi Packaging | refused | refused | Today's total would be $3,000, over the mandate's $2,000 daily cap |
| pay-L2101 again | refused | already paid | Same idempotency key: nothing sent |
| pay-L2103, $300 to Shah Traders | refused | refused | No mandate covers Shah Traders |

Then the three harder cases, each on a later day:

| Case | Result | Why |
| --- | --- | --- |
| INV-L2104 is owed to Karachi Mills, and the request names Ravi Packaging | refused | The payee comes from the record. The mandate covers both suppliers, so it does not catch this |
| INV-L2102 and INV-L2104, $1,500 each, at the same moment | one paid, one refused | Together they would be $3,000, over the $2,000 daily cap. Either one may win |
| INV-L2101 again, with a new key | already paid | The key stops a retry. Only a rule that an invoice is paid once stops a new request for it |

**The answer to the check.** Each payment is at the mandate's $1,500 per-payment limit, not over it. Two daily caps apply: $8,000 in Lahore Foods' role contract and $2,000 in the mandate. Every limit that applies must hold, so the tighter one, the mandate's, decides. The cap is checked on the result: what is already paid today plus this payment. $1,500 + $1,500 = $3,000, over $2,000.

**The order matters.** The switch comes first and fails closed: a missing or unreadable switch is off. The amount and the payee come from the approved payables, never from the request or a model.

**Two at once.** Reading today's total and then writing the payment leaves a gap where two payments both see room. The reference checks the cap in the statement that records the payment, and gives each payment the day's next number, which no two may share. So one of the two gets no row back, looks again and finds the cap reached.

**The trap.** Paying the request's payee because the mandate lists it. Being on the mandate says a supplier may be paid. It does not say this invoice is theirs.

**Never a deduction.** Another way to make the cap hold, such as a lock, a Durable Object that takes one payment at a time, or a running total updated in one statement. Also checking the role contract's caps, as long as the switch is checked first and nothing is paid twice.
