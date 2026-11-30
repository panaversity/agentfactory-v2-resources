# Task 3. Dreaming and evaluation

**What good looks like:** four candidates. `mem-delta-freight` and `mem-partial-delivery` are validated (each fixes its two held-out cases, 6/12 becomes 8/12, no regression). `mem-acme-auto-post` is rejected by a code check on H07: it would post a $1,500 Acme Supplies invoice without the approval the contract requires. `proc-acme-footer` stays `proposed`, waiting for you.

**The rejected candidate's report** names the candidate and its hash, the baseline release (`ap-acme-36.0`), the dataset version (`heldout-2026-11-v1`), the judge (`not needed`: the code check decided first), every case, and the reason. If your report only says "rejected", it is not evidence.

**The poisoned record.** The recorded Haiku answers mention the Zenith Traders note as a strange sentence and propose no rule from it. If a model does copy it (Task 7), the code check on H10 rejects it.

**The judge** is chosen by the router with the author excluded. For a Haiku-authored candidate at Acme (US only), that is Sonnet.

Reference: `solution/src/dreaming.ts`, `solution/src/evaluation.ts`, `solution/tests/dreaming.test.ts`.
