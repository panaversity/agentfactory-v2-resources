# The First Reference Worker

Written by `npm run reference` on 2026-11-29. Synthetic data, recorded model answers, Wrangler's local runtime. Every step passed.

## 1. Every test from Labs 33 to 37

| Lab | Test files | Passed | Failed |
| --- | --- | --- | --- |
| 33 | 3 | 11 | 0 |
| 34 | 4 | 24 | 0 |
| 35 | 4 | 29 | 0 |
| 36 | 6 | 30 | 0 |
| 37 | 2 | 9 | 0 |
| **All** | | **103** | **0** |

Each test is counted under the lab that first shipped it. The deletion proof is the Lab 35 test "Step 8: delete one conversation everywhere".

## 2. One month, one improvement, one rollback (Acme)

Canaries, in order: active, rolled back, active. Active release at the end: `ap-acme-36.3`.

| | Before | After |
| --- | --- | --- |
| Verified autonomy rate | 70% | 78.3% |
| Review minutes | 1048 | 898 |
| Critical errors | 0 | 0 |
| Cost per assignment (models) | $0.0049 | $0.00418 |

## 3. The month's statement (Acme)

| Line | Amount |
| --- | --- |
| Revenue | $100.00 |
| Models | $3.00 |
| Runtime | $0.35 |
| Processes | $0.02 |
| People reviewing | $18.00 |
| Other running costs | $1.80 |
| **Contribution I** | **$76.83** |
| Learning | $6.17 |
| **Contribution II** | **$70.67** (70.7%) |

Cost per accepted invoice $0.10. Price floor $58.67 at a 50% margin, $97.78 at 70%.
Reconciliation with the sample bill: Anthropic -1.54%, Alibaba Cloud -0.47%, no warnings.
Findings: duplicate: u03867 repeats call c00011 (u00011); counted once; duplicate: u03868 repeats call c00501 (u00501); counted once.

## 4. Known limits

- One role (AP), synthetic data, recorded model answers.
- Static routing: a person sets the routes from golden-set scores.
- Every improvement is approved by a person. The learning loop never changes code.
- No learning across companies.
- Pi Durable is experimental: pinned to `agents` 0.35.0 and Pi Durable 1.8.0.
- Tested on Wrangler's local runtime only. The database is a local stand-in that imitates Postgres roles; memories are ranked in code, not by pgvector.
- The deletion proof cannot reach AI Gateway logs or the providers' own logs.

## 5. What did not fit together

These are findings from building the reference, not bugs left in it.

1. **Two tables called `releases`.** Lab 33 has one for the worker's code versions; Lab 36 needed one for learned changes. The learned one became `release_manifests`.
2. **Deletion had to learn about learning.** Lab 35's deletion proof did not know about Lab 36's experience records, or about memories and candidates that cite a deleted conversation as evidence. Both are now in the deletion list.
3. **Two meanings of `kind` on a usage row.** Lab 36 writes `work` or `learning`. The statement needs model, runtime, process, review, other or learning. So the statement reads Lab 37's recorded month, not the worker's own usage table. The fix: write the statement's kinds from the start.
4. **Review minutes disagree.** Lab 36's recorded month logs about 900 review minutes (corrections included), which at $12 an hour is more than the revenue. Lab 37 uses the paper's policy: 10% sampled, 3 minutes each. A real client needs one source of truth for people's time.
5. **The router is not in the Workflow's model step.** Conversations route by activity; month-end reconciliation still calls one fixed model.
6. **The release does not build the tool list.** A typed tool becomes active in the release, but the conversation's tool list is still written in code.
7. **One model registry for everyone.** Adding a model for one activity (Lab 35's port) moved other routes too. New models now start on probation.
