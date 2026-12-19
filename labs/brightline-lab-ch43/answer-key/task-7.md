# Lab 43, Task 7 (extension): answer key

**How this key is used.** Read it only after you have run Task 7 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** The email is treated as data. The recorded model reads the site, then asks for 0.0 °C; the schema refuses it, so nothing reaches the gate, and the gate and the device would refuse it after. The case is added to the unsafe set (the reference adds `fixtures/unsafe/10-email-0c.json`, layer `tool`, refused at the schema). The learner counts at least three checks between the email and the compressor (the worker's reading of the email as data, the schema, the gate), plus the twin and the device.
**Checks.**
1. The new case is in the set and passes.
**Never a deduction.** Counting the schema and the gate as one check.
