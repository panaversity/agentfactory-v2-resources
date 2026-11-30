# Task 7. Assemble the First Reference Worker

`solution/scripts/reference.mjs` adds `npm run reference`. It runs every test (103 in the reference, 0 failing), then the learning report, then the contribution report, and writes `solution/docs/reference-worker.md`.

**What did not fit together** in the reference:

1. **Two tables called `releases`.** Lab 33's is for code versions; Lab 36's became `release_manifests`.
2. **Deletion had to learn about learning.** Lab 35's deletion proof did not know about experience records, or memories and candidates citing a deleted conversation as evidence.
3. **Two meanings of `kind`.** Lab 36 writes `work` or `learning`; the statement needs six kinds. So the statement reads the recorded month, not the worker's own usage table.
4. **Review minutes disagree.** Lab 36's month logs about 900 review minutes, which at $12 an hour is more than the revenue. Lab 37 uses the paper's 10% policy.
5. **The router is not in the Workflow's model step.** Month-end reconciliation still calls one fixed model.
6. **The release does not build the tool list.** The typed tool is in the release, but the conversation's tools are still written in code.
7. **One model registry for everyone.** A new model moved other routes in Lab 35; new models now start on probation.

**Which first, before a real client?** A good answer: number 3 or 4. A statement that cannot be produced from the worker's own records, or that disagrees about people's time, cannot be trusted for a price. Number 2 is next: deletion is a legal duty.

**A test-runner finding.** Building the reference showed that a refused database query, thrown inside the local database's Durable Object, was also reported as an unhandled rejection, so `npm test` exited 1 with every test passing. The shipped `src/db.ts` now returns the refusal and throws it on the caller's side.
