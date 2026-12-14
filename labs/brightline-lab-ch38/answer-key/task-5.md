# Task 5. Quiet days

`solution/src/ambient/quiet.ts`.

Precision is "of what we sent, how much mattered": with nothing sent, there is nothing to divide by. Recall is "of what mattered, how much we caught": with nothing material, the same. Both are `"undefined"` on the three quiet days. Reporting 0 makes a perfect quiet day look like a failure; reporting 1 claims something nobody measured.

On the reference day, labelled with `msg-<7781@metroflour.example>` and `bank-9001` as material, the two notifications point at exactly those two events: precision 1, recall 1.
