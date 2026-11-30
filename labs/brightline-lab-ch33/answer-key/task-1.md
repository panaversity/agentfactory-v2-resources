# Task 1. Write the spec and the tests

A full set is in `solution/tests/failure.test.ts`. Read it after you write your own.

What the right tests check:
1. **Crash after the post.** `armCrash()`, then send an invoice under the limit. Count the ledger's posts for that invoice: exactly 1. Count its post calls: 2, because the tool ran again with the same key. The final reply says "already posted".
2. **Restart while waiting.** Wait until an approval is `waiting`, then `restartAll()`. The approval is still `waiting`, and answering its link still gives `delivered`.
3. **Rejected.** The reply contains `rejected by ana.morales: <your reason>`, and the ledger has no post.
4. **Wrong person, and twice.** A link forged for another reviewer is refused. The right link works once; the second click gives `link already used`. At most one post.
5. **No answer in time.** `advance(id, 3 * DAY + 60_000)`. The reply says "flagged for a person", the approval's status says flagged, and there is no post.
6. **Two messages at once.** Send two with `Promise.all`: both accepted, and each invoice posted once. A repeated operation ID is refused.
7. **No API key.** `env.ANTHROPIC_API_KEY` is undefined and `MODEL` is `haiku` or `economy`.

The usual mistake is test 1 checking only the reply. A worker can say "posted" and have posted twice. Ask the ledger.

If you changed the spec, change the test: a $300 limit means a different invoice may need approval, and a second reviewer means test 4 tries a third person who is in neither place.
