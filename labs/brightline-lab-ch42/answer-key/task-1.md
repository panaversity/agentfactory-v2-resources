# Lab 42, Task 1: answer key

**How this key is used.** Read it only after you have run Task 1 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** `NOTES.md`: the device opens the link; identity comes from the key, checked by the twin's challenge; a wrong certificate means no link, a logged refusal, rules still running. One link for the run, with growing backoff on reconnect. The network code sits in its own crate that the board uses (the reference's `device/link`), so Lab 41's kit still finds none in `device/laptop-board`. The envelope has `type`, `seq`, `taken_at`, `mono_ms` and `body`, and no identity fields. Against the wrong-certificate server: refusal naming the host, no link, rules running.
**Checks.**
1. The kit's wrong-certificate test passes.
2. The learner can point to the line that checks the certificate (in the reference, `ClientConfig::builder().with_root_certificates(roots)` in `device/link/src/lib.rs`), and a test fails when it is weakened: swapping it for a verifier that accepts any certificate fails the kit's wrong-certificate test, and dropping the test issuer from the roots fails the first Task 1 test.
3. A body with a `device` field is refused by the envelope schema.
**Never a deduction.** Using a different backoff schedule.
