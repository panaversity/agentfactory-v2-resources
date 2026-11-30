# Task 1. Write the spec and the failure tests

An example spec is in `solution/spec.example.md`; the tests are in `solution/tests/crash.test.ts`.

**The prediction.** Test (a) is the hardest. Tests (b) and (c) need a run that can pause and be answered, which every foundation offers. Test (a) needs the run to come back by itself after a crash *and* not repeat the payment. That needs two things together: something that wakes the run, and a key that is the same on the second try.

**What to check in the tests.** Test (a) asks the ledger: one post for INV-1001, and two post calls (the tool ran again with the same key). A test that only reads the reply would pass a worker that paid twice.
