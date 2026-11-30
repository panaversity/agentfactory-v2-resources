# Lab 25, Task 1: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 25 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch25/build_lab25.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch25.md`.

**Your prediction, if it matched:** the list of fields, which names the total and never says which amount it is.

**What good looks like:** the red case's answer is valid JSON with every field in place, and the check in code passed its shape. Its total is the invoice's subtotal. None of the six names fits well, because they say what went wrong in an answer. The table in 25.6 says what the prompt was missing, in its last row: a constraint that names the variant, here which amount is the total. The exam guide calls the fix instruction clarity. An example is not the fix, because the structure of the answer was not invented. The new check stops the recorded answer, with a reason that names the total. The prompt has no sentence that says which amount is the total. The change is four words in one sentence: the total, including tax. After it, the red case matches Ana's labels on every field.

**Checks.**

1. The red case is `x14`, INV-8317 from Scioto Office Products. Ana's values: a subtotal of $855.81 (85581), tax of $64.19 (6419) and a total of $920.00 (92000). The red answer has an `amountCents` of 85581, its subtotal. TODO(run): no answer is recorded, so the kit cannot show the red answer yet. TODO(editor): which invoice is the red case, and its three amounts, are Lab 24's proposals.
2. The answer is valid JSON with all eight fields, and Lab 24's check in code passed it: that check looks at the shape only.
3. The agent says that none of the six names fits well, and names the missing piece from 25.6's table: a constraint that names the variant. It says an example is not the fix.
4. `src/extract/validate.ts` exists before any change to the prompt. It is plain code, with no model call. It refuses an answer whose total is not its subtotal plus tax, to the cent: 85581 + 6419 is 92000, and the answer says 85581. It returns `needs_review`, and the reason names the total. Its test passes with no key.
5. The version 1 prompt has one sentence for the total: "`amountCents`: the invoice's total, in whole cents." No sentence says which amount is the total.
6. The diff between `prompts/extract-invoice.v1.md` and `prompts/extract-invoice.v2.md` is one line: that sentence becomes "`amountCents`: the total, including tax, in whole cents." `git diff lab25-start -- prompts/extract-invoice.v1.md` shows nothing: the old file is unchanged.
7. The extraction step names the prompt's version in one place, and it now names version 2.
8. The red case, run alone and live, is one request. TODO(run): its new answer beside Ana's labels. It must match on every field.
9. `ports/ch25.md` has the case, the name of the failure, the missing piece, and the one sentence that changed.

**Never a deduction:** skipping the live step, a different wording of the reason as long as it names the total, a different name for the test file, and a sentence that says the same thing in other words, as long as only that one sentence changed.
