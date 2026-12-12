# Task 8. The pay switch (extension)

`solution/src/bricks/commerce.ts` and the `pay_switch` and `payments` tables in `solution/migrations/0008_bricks.sql`.

**Turning the switch on.** `setPaySwitch` with a bare name ("ana.morales") is refused. Turning the switch on is itself an action a person approves: the kit signs `switchOn.evidence` for the action `set_pay_switch` with state `on`, and `setPaySwitch` passes it to Task 6's `checkApproval`. Turning it off needs no approval, because off is always safe.

| Request | Switch off | Switch on | Why, with the switch on |
| --- | --- | --- | --- |
| pay-L2101, $1,500 to Karachi Mills | refused | paid | Covered by the mandate; today's total $1,500 |
| pay-L2102, $1,500 to Ravi Packaging | refused | refused | Today's total would be $3,000, over the mandate's $2,000 daily cap |
| pay-L2101 again | refused | already paid | Same idempotency key: nothing sent |
| pay-L2103, $300 to Shah Traders | refused | refused | No mandate covers Shah Traders |

**The answer to the check.** Each payment is at the mandate's $1,500 per-payment limit, not over it. Two daily caps apply: $8,000 in Lahore Foods' role contract and $2,000 in the mandate. Every limit that applies must hold, so the tighter one, the mandate's, decides. The cap is checked on the result: what is already paid today plus this payment. $1,500 + $1,500 = $3,000, over $2,000.

**The order matters.** The switch comes first and fails closed: a missing or unreadable switch is off. The amount comes from the approved payables, never from the request or a model.

**Never a deduction.** Also checking the role contract's caps, as long as the switch is checked first and nothing is paid twice.
