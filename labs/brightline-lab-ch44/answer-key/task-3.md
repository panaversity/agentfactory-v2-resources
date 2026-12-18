# Lab 44, Task 3: answer key

**How this key is used.** Read it only after you have run Task 3 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** A driver behind the adapter for the four calls, a reference file with the interface version (1.4), the places, the door zone, the 30% battery limit and no reused job ids, and contract tests against the vendor's simulator. One tool, `request_tote_move(tote, to)`, with `tote` and `to` as enums and the from taken from the twin (T-116 put in bay 1 on the twin is fetched from bay 1). The same job id twice gives one job. A `path`, `speed`, `angle_deg` or `from` argument fails the schema. A renamed vendor status changes one line in the driver (its status map); until it does, the driver reports the status as unknown with the vendor's word, never as one it knows. A job whose report never came is `not_confirmed`.
**Checks.**
1. No movement arguments in the tool.
2. The from comes from the twin.
**Never a deduction.** Exposing `cancel` as a separate tool with a reason.
