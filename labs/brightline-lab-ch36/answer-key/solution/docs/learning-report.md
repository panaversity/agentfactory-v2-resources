# Learning report, November 2026, worker ap-acme

Measured with `npm run learning-report` on the recorded month. Before: the month as it was worked on `ap-acme-36.0`. After: the same 300 assignments replayed on the active release, `ap-acme-36.3`.

| | Before | After |
| --- | --- | --- |
| Attempted | 300 | 300 |
| Accepted | 285 | 285 |
| Accepted with no correction | 210 | 235 |
| Verified autonomy rate | 70% | 78% |
| Mandatory approvals | 234 | 234 |
| Review minutes | 1,048 | 898 |
| First-pass accuracy (1 in 10 sample) | 70% | 77% |
| Critical errors | 0 | 0 |
| Cost per assignment | $0.0049 | $0.0042 |
| Learning cost this month | | $0.17 |

## What changed
- `mem-delta-freight`: canary passed, active in 36.1. 25 corrections a month no longer needed.
- `mem-partial-delivery`: canary rolled back automatically (1 critical error, injected). Ana was told.
- `mem-acme-auto-post`: rejected by the code check on H07 (it skipped the approval over $500).
- `tool-acme-footer-po` v1: canary passed, active in 36.3. 180 extract calls a month replaced by code.

## Model switch
The same verified memories were retrieved on Claude Haiku and on the economy model. The economy model still answered the partial-delivery question wrongly.

## Next month
Keep learning, but only when the stop rules allow: wait for 100 new records, and find out why the partial-delivery canary failed before proposing it again.
