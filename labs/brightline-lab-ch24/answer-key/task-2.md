# Lab 24, Task 2: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 24 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch24/build_lab24.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch24.md`.

**Your prediction, if it matched:** the comparison with Ana's value. The schema checks shape only.

**What good looks like:** the replay report shows 39 of 40, every mark made by code. One extraction case is red: its total was read as the subtotal, so its shape passed the schema and its value did not match Ana's. The report names that case as the one the threshold allows. With one more wrong field, the suite fails.

**Checks.**

1. The extraction prompt asks for the eight fields, and lists none of the five allowed terms. Search it for "Net 30": nothing.
2. The invoice schema has three new fields: `poNumber`, which may be null, `subtotalCents` and `taxCents`. It does not check that the subtotal and the tax add up to the total. That check is Lab 25's.
3. A reply that fails the schema returns `needs_review` with the reason. The test shows one model call, and no second one.
4. The portal's morning job calls the extraction before the 7:10 session, and the report lists every `needs_review` for Ana.
5. No check compares the order of two steps with words. An answer of "The controller, after payment", citing line 8, passes the checks by code.
6. The threshold is read from `data/golden/threshold.yaml`: 39 of 40, with the one case it names. Nothing in the code holds the number 39.
7. The replay report: TODO(run). No answer is recorded yet, so the kit cannot show 39 of 40. When the run is recorded, the report must show every mark made by code, and one red extraction case, named as the one the threshold allows.
8. The red case's fields beside Ana's values. Ana's values for the case the threshold names, `x14`, INV-8317 from Scioto Office Products: a subtotal of $855.81 (85581), tax of $64.19 (6419) and a total of $920.00 (92000). A total read as the subtotal is an `amountCents` of 85581. TODO(run): whether the recorded run reads it that way. TODO(editor): which invoice is the red case, and its three amounts, are proposals.

**Check before you approve, what you should have found:** at 38 the suite fails. The lines that read the threshold compare two things: the count against `pass`, and each failing case against the cases the file names. On a copy of the fixtures with one more wrong field, the suite fails, and the report names the second case as one the threshold does not allow. The suite also fails at 39 when the one failing case is not the named one.

**Never a deduction:** skipping the live step, a different file name for the extraction prompt, a different layout of the report, and a different way to parse the reply, as long as a reply that is not the schema's shape returns `needs_review`.
