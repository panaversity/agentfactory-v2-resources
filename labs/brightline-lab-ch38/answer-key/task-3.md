# Task 3. Code checks the money

`solution/src/ambient/money.ts`.

| When | Balance | Pay Thursday 26 Nov | Keep Friday 27 Nov | Ask Monday 30 Nov |
| --- | --- | --- | --- | --- |
| 08:00 | 210,000 | leaves 126,000: passes | leaves 126,000: passes | — |
| 08:30 | 150,000 | leaves 66,000: fails (payroll 120,000) | leaves 66,000: fails | 150,000 + 95,000 − 84,000 = 161,000: passes |
| 09:10 (Task 7) | 170,000 | leaves 86,000: fails | leaves 86,000: fails | 181,000: passes |

`facts` counts only bank lines after the books' `asOf` (07:00 on the 24th). The quiet days' credits are already in the opening balance; counting them again is the most common mistake here.

**If the settlements are late.** The cash rule counts a settlement once its day has come, so on Monday the code counts the 95,000. If the bank shows they have not actually come, paying Monday would leave 66,000, less than payroll. That is a new fact: the record moves to a new revision, Farah's approval no longer matches it, and the worker re-plans and asks her again instead of paying. The Monday option is a proposal to Metro Flour, not a promise to pay before the money is in.

**A date must be a date.** `isDate` accepts only `YYYY-MM-DD` that survives a round trip through `Date`: `2026-11-31` becomes 1 December, so it is refused, and so is `tomorrow`. Comparing strings alone would let both through.
