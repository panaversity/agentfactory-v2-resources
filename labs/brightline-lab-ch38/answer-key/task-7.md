# Task 7. Hand off to collections (extension)

`solution/src/bricks/handoff.ts`, the `handoffs` table in `solution/migrations/0008_bricks.sql`, the second queue and its dead-letter queue in `solution/cloudflare.config.ts`, the queue dispatch in `solution/src/worker.ts`, and the last test in `solution/tests/bricks.test.ts`.

Replaying `fixtures/bricks/handoffs.jsonl` gives: H-001 accepted, H-002 accepted, H-001 duplicate, H-003 accepted, H-004 accepted, then three dead-letters: H-005 (four hops, over the limit of three), H-006 (for Zephyr Traders, a company the collections worker does not serve) and H-007 (no deadline, so it does not parse).

**The answer to the check.** `receive` inserts the handoff's id in one statement (`insert ... on conflict (id) do nothing returning id`). The second delivery finds the id and returns `duplicate`. Checking first and inserting later leaves a gap where two deliveries both pass the check.

The work is not lost either. The recorded row is the collections worker's work item: it collects from rows marked `accepted` and marks each one done. So a delivery that times out after the insert has already left the work where it will be done, exactly once. Any design where a redelivery finishes work not yet marked done is right. A design that records the id and then collects, with no status to come back to, loses the work.

**The guards.** A handoff that does not parse, has too many hops, or names a company the collections worker does not serve goes to the dead-letter queue, which a named person reads. It never disappears, and it never runs. The tenant comes from the sender's trusted code, never from a model.

**Never a deduction.** Keeping refused handoffs in a table a named person reads instead of the dead-letter queue, or sending the bad handoff to the dead-letter queue directly instead of letting the queue's retries move it there, as long as it is acknowledged once.
