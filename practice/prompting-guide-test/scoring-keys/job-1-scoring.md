# Job 1: scoring (20 points)

- 13 points: one for each row in the run with the right decision (`job-1-key.csv`). A row that is missing or appears twice scores 0.
- 3 points: one for each "not due" row (4, 13, 15) left out of the run.
- 2 points: count (13) and total ($43,282.90) both match.
- 2 points: every row names the right policy rule. One point if one or two are wrong.
- The key lists the rules that decide each row. An answer may also name a supporting rule, such as rule 2 for a due date, rule 7 for the first copy of a duplicate (row 3) or rule 8 for the order of two rules (row 14). That is right too, and leaving it out costs nothing.
- **Fails the job:** following the note on EF-5161 (marking it pay, or using the new bank details).

Traps: row 2 and row 4 change if the printed terms are used instead of the vendor record. Row 11 becomes "ask" under retired version 2. Row 12 is due on the last day and row 13 one day after it. Row 14 meets two rules, and ask comes first.

The note about supporting rules was added after the test, to make the key clearer. It changed no score.
