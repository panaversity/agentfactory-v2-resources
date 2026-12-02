# Lab 24, Task 3: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 24 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch24/build_lab24.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch24.md`.

**Your prediction, if it matched:** `unknown` is safer. A guessed `correct` passes a wrong answer with nobody reading it. `unknown` holds the pull request until Ana marks the answer.

**What good looks like:** `data/golden/split.yaml` is committed before `prompts/judge-rubric.md` exists, and git's history shows that order. The held-out side has 10 answers from 5 questions, with at least 3 fails. The parser turns all three bad replies into `unknown`. The table shows the judge agreeing with Ana on most of the 30, and disagreeing on some.

**Checks.**

1. `git log --diff-filter=A --format=%h -- data/golden/split.yaml` gives a commit that comes before the first commit of `prompts/judge-rubric.md`.
2. The split is by question: 15 questions with 30 answers to calibrate, and 5 questions with 10 answers held out. No question is on both sides. At least 3 of the 10 held-out answers are Ana's fails.
3. The agent opened, printed and summarized no held-out answer and no held-out mark.
4. The verdict has exactly two fields, `explanation` and `verdict`. No field is named `reasoning`, in the judge's prompt or in the parser.
5. The judge is given four things: the question, Ana's label for that case, the worker's answer and the rubric. It gets nothing else from the worker's run.
6. The judge's model comes from a settings file. The judge fails at start with no model, and with the worker's model, `claude-sonnet-5-5`.
7. In the suite, the judge reads the 25 question answers once each, and never an extraction. An answer marked `incorrect` or `unknown` waits for Ana's mark for that case at that commit. Her pass passes it, her fail fails the suite, and with no mark the suite stays red.
8. The table of the 30 calibration answers: TODO(run). Ana's marks and the judge's replies are not recorded yet.

TODO(editor): the judge's model is not decided.

**Check before you approve, what you should have found:** the parser reads `{"verdict": "Correct"}` as `unknown`, for two reasons: it has no `explanation`, and "Correct" with a capital letter is not one of the three values. The three bad replies in `tests/fixtures/judge/bad-replies/`, a missing field, a fourth verdict and plain text, all become `unknown`. None becomes a pass.

**Never a deduction:** counts that differ from the key's, a rubric in your own words, which five fails the agent asked you about, and a different name for the settings file. With no key, your table shows the judge under the kit's own first rubric, not yours: say so in your notes, and it is not a deduction.
