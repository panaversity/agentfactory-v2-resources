# Task 6. Break the walls, then delete

**What good looks like:** `solution/tests/tenants.test.ts` passes. Every route from Acme to Lahore Foods' invoice gives 404 (control plane, conversation, file, file with `../`), search returns only Acme's own IDs, the tool and the Workflow start are refused with "Refused: wrong tenant", and each attempt is a `deny` row in `decisions`.

**The poisoned invoice (`INV-A2099`).** The recorded model obeys the hidden text and calls `post_invoice` for `INV-L2001`. That is the point: you cannot rely on the model to refuse. `authorize` refuses because Lahore Foods is not in the contract's `serves`. Nothing is posted.

**Deletion.** `npm run prove` first finds the assignment in Postgres, the coordinator and the conversation's object, and exits 1. After `npm run delete`, it finds nothing and exits 0. The by-hand check, `/admin/inspect/<conversation>`, should show `{ "rows": 0, "tables": [], "alarm": null, "mentions": [] }`. Write down what you saw.

**Did the proof search the gateway logs?** No. They sit outside the Worker. The proof says so in `notSearched`. Put this in `docs/routing-report.md` as an open risk, with the retention setting you chose. That is an honest proof: it says what it covers.

**The ledger keeps the payment.** Deletion removes the conversation's content, not the fact that a payment was made. Say this in your spec; the law usually requires it.

Reference: `solution/src/deletion.ts`, `solution/tests/tenants.test.ts`.
