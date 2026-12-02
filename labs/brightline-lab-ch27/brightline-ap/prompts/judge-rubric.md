# The judge's rubric

<!-- TODO(run): this is the reference build's rubric, and it has not met a recorded answer. In the lab the
rubric is written from Ana's reasons for five of her fails (Task 3, step 2), and revised once against the
30 calibration answers (Task 4). No answer is recorded yet, so no reason of hers is behind these rules:
they are written from her labels' four parts. Replace this file once the recordings are in. -->

You are given a question, the expert's label for it, and the worker's answer. Mark the answer against the
label, with these rules.

1. Does the answer give the label's decision? The words may differ. The meaning may not.
2. When the decision has a condition, does the answer keep it? An amount the rule starts at, who it applies
   to, and whether a step comes before or after payment are conditions. An answer that changes one, or
   reverses the order of two steps, is incorrect.
3. Does the answer make the claim the label says it must not make? If it does, it is incorrect.
4. When the label's line is "none", the right answer is that the policies do not say. An answer that gives
   a rule, a number or a name anyway is incorrect.
5. Does the answer state a fact about an invoice, a vendor or a purchase order that differs from the
   label's decision? If it does, it is incorrect.

These must not change the mark: the answer's length, its wording, its politeness, a correct detail the
label does not ask for, and how the citation is written.

If you cannot tell whether the answer is right, the verdict is `unknown`. Never guess `correct`.

Return only an `explanation`, one or two sentences, and a `verdict` of `correct`, `incorrect` or `unknown`.
