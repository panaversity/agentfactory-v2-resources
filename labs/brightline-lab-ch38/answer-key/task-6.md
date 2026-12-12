# Task 6. Approvals

`solution/src/bricks/approval.ts` and the `used_nonces` table in `solution/migrations/0008_bricks.sql`.

| Input | Approved | Why |
| --- | --- | --- |
| The WhatsApp "yes" | No | A reply is data. It cannot prove who sent it or which action it means |
| Expired evidence (10 December) | No | Expired |
| Valid evidence | Yes, once | Signed, the approver role from the role contract (`ap-manager`), unexpired, bound to this action's hash, nonce unused |
| The same evidence again (replayed) | No | Its nonce was already used |
| Evidence for $6,400 instead of $640 | No | Its hash is for a different action |
| Evidence signed by a clerk | No | A clerk does not hold the role the contract names |

**The answer to the check.** The nonce is claimed last, after every other check passes, in one statement. Claimed first, a piece of evidence that then fails another check has used up its nonce, and a person must approve again for nothing. Checked but not claimed, the same evidence approves twice.

**Where the role comes from.** `checkApproval` reads `approver_role` from the role contract the manifest names. If the company changes who approves, the contract changes and the code does not. A role's name written into the code is a rule outside the contract, the fault Task 1 looked for.

**Approval is not authority.** The evidence approves this one action. The worker still runs `authorize` with its own role contract, so evidence for an invoice over the contract's limit approves nothing the contract forbids.

**The trap.** Claude Code sometimes hashes the action as `JSON.stringify(action)`. Two objects with the same fields in a different order then give different hashes. Sort the keys first.
