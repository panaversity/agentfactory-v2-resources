# Lab 24, Task 4: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 24 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch24/build_lab24.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch24.md`.

**Your prediction, if it matched:** the rubric. Her marks are what the judge is measured against, so changing one to match the judge would measure nothing.

**What good looks like:** one rubric revision, committed before the held-out run. `data/golden/marks.csv` is unchanged since `lab24-start`. The report carries a line in the form "agreed with Ana on 9 of her 10 held-out answers: 6 of 6 passes, 3 of 4 fails". Every held-out disagreement has its paragraph. The last two lines say that 40 cases teach the method and find failures, and do not give production-level confidence.

**Checks.**

1. `git log --oneline -- prompts/judge-rubric.md` shows two commits: the first rubric and one revision. The revision's commit comes before the held-out run.
2. `git diff lab24-start -- data/golden/marks.csv data/golden/labels.csv` prints nothing.
3. The agreement is given as counts, on her passes and on her fails apart, and by the failure name each of her fails carries. No percentage stands alone.
4. The real counts: TODO(run). The line "9 of her 10 held-out answers: 6 of 6 passes, 3 of 4 fails" is the page's form, and not a result.
5. `docs/judge-calibration.md` names the judge's model and the rubric's commit, and has one paragraph for every held-out disagreement: the answer, Ana's mark, the judge's verdict and why they differ.
6. It ends with the two lines: what 40 cases can show, and what they cannot.
7. It has the note: the 10 held-out answers are now used, and a later change to the rubric needs new held-out answers from Ana.
8. The suite's report prints the held-out agreement beside the judge's numbers.

**Never a deduction:** counts that differ from the page's form, a judge that agrees less often than you hoped, and the wording of your paragraphs. You and Ana read the number together before anyone trusts the judge: no source gives a pass figure for it. With no key, the counts are the kit's recorded judge under the kit's first rubric, and saying so in `docs/judge-calibration.md` is right.
