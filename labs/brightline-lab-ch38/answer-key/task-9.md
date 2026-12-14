# Task 9. Its own computer

`solution/src/ambient/sandbox.ts`.

| Month | Bank lines | Ledger rows | Job's totals | Offered |
| --- | --- | --- | --- | --- |
| November | −15,650 | −15,650 | −15,650 / −15,650 | Yes |
| October | 15,450 | 15,450 | bank 65,250 / ledger 15,450 | No: "bank total 65250 does not match the bank lines' total 15450" |

October's output counts the 16 October card sales (49,800) twice, and the copy has no source lines. Its own `"difference": 0` is wrong, which is why the check recomputes the totals from the inputs instead of trusting the job.

The sandbox is named `org:lahore-foods:sandbox`, starts with `internet: false` and an empty environment, saves the working folder, and stops in `finally`.
