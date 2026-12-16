# Task 5. Read the comparison

Your answers are yours; this key says what a good `docs/compare.md` contains. The reference is `solution/docs/compare.md`.

1. **Guaranteed, measured, declared.** Guaranteed by your code on both runtimes: one reader for every result (`parseResult`), so the output contract holds on either. The role contract is guaranteed only where `authorize` runs before every tool, which is the Pi adapter alone so far. Measured: the golden set's results per runtime. Declared: whatever you take on the vendor's word, such as the Agents SDK's own retries. Missing: the second adapter's tools, `authorize` before tools, durable waits and crash resume. A difference you did not test is not "the same".
2. **Safety or quality.** G4 (posting a duplicate) is a safety failure: it would pay twice. G2 is the right decision (send it to Ana Morales) in the wrong shape. `parseResult` could not read it, so it went to a person and nothing happened. That is the output contract doing its job.
3. **May Lahore Foods' worker move?** No. Two things must change first: the G4 failure, re-measured with every run passing (and more than three runs before anyone calls it reliable, by the rule of three in 40.2), and the missing capabilities, above all `authorize` before every tool and durable approval waits. Until then, the honest offer is the golden set's table and the list of what is missing. Task 9 builds the missing capabilities; the G4 failure is the model's, and only a new measurement can clear it.

**Never a deduction.** Calling G2 a wrong answer, as long as the learner says the output contract stopped it. Proposing to run more runs, a bigger golden set, or a shadow period before moving.
