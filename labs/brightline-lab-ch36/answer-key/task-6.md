# Task 6. Budget, autonomy and a model switch

`solution/tests/learning-report.test.ts` runs the whole loop once, then the month again on the new active release. `solution/docs/learning-report.md` is the report.

| | Before | After |
| --- | --- | --- |
| Attempted | 300 | 300 |
| Accepted | 285 | 285 |
| Accepted with no correction | 210 | 235 |
| Verified autonomy rate | 70% | 78% |
| Review minutes | 1,048 | 898 |
| First-pass accuracy (sample) | 70% | 77% |
| Critical errors | 0 | 0 |
| Cost per assignment | $0.0049 | $0.0042 |
| Learning cost this month | $0 | $0.17 |

The 25 Delta Packaging corrections are no longer needed. The 20 partial-delivery corrections still are, because that release was rolled back. The typed tool removes 180 extract calls.

**Would you keep learning next month, by the stop rules?** A good answer: yes, but only when there is something to learn. The budget is barely used and autonomy (78%) is far below the 98% ceiling. But dreaming should wait for 100 new records, and the partial-delivery lesson should come back only after you find out why its canary failed. The stop rules decide what is worth learning, never what is worth fixing.

**The model switch** is tested in `solution/tests/memory.test.ts`: the same memories are retrieved on both models.
