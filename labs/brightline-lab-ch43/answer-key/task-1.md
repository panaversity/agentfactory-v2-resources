# Lab 43, Task 1: answer key

**How this key is used.** Read it only after you have run Task 1 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** 43.1's five tools: `read_site`, `explain_limit` (read-only), `request_setpoint` (2.0 to 5.0 °C, steps of 0.5), `request_compressor` (`auto` or `off`), `request_defrost` (10 to 30 minutes). Plus a fan request (`request_fan`, with the speeds in the reference file), added with a reason: the policy lets the worker ask for the fan, and 15:20's request is for it (the kit's Task 5 test calls it). No `device`, `site`, `org` or `company` argument; no free-text command tool. Descriptions say the tool returns a status and never "done". Read tools are marked read-only.
**Checks.**
1. The kit's tool-list test passes.
2. A 0.0 °C setpoint fails the schema.
3. Every added or removed tool has a reason in `NOTES.md`, the fan request's included.
**Never a deduction.** An extra read tool with a reason, such as `read_history`.
