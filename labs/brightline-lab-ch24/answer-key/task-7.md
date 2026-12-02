# Lab 24, Task 7: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 24 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch24/build_lab24.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch24.md`.

This task is practice. The developer exam does not examine it.

**Your prediction, if it matched:** the cases, labels, marks and rubric move unchanged. The agreement with Ana is earned again by every new judge.

**What good looks like:** `data/golden/` is unchanged by the port. The Promptfoo run on the fixtures gives the same marks by code as `npm run eval`. `ports/ch24.md` has three agreement lines, or two without the advanced path, each as counts on Ana's passes and fails. It says what Promptfoo's judge returns, and that a judge with no model named may be the model that wrote the answers.

**Checks.**

1. `git diff ch24 -- data/golden/ prompts/judge-rubric.md` prints nothing.
2. `ports/openai/promptfooconfig.yaml` takes its test cases from `data/golden/cases.yaml` and `data/golden/labels.csv`. It holds no copy of a case or a label.
3. Its checks by code are the suite's: each extracted field against Ana's value, and for a question, her line and her words. On the fixtures, the marks by code match the suite's, case by case. TODO(run): the fixtures in `tests/fixtures/openai/` are not recorded yet.
4. The judge is an `llm-rubric` check, with `prompts/judge-rubric.md` unchanged. The file names the judge's model, and it is a different model from the one that answers. TODO(editor): which OpenAI model judges is not decided.
5. `ports/ch24.md` says what Promptfoo's judge returns, which is `reason`, `score` and `pass`, and how you mapped it to `correct`, `incorrect` and `unknown`. Promptfoo has no "unknown" of its own, so anything that is not a plain pass or a plain fail must map to `unknown`.
6. The agreement lines are counts on Ana's passes and her fails apart, beside the Claude judge's counts from `docs/judge-calibration.md`. TODO(run) for every count.
7. The rubric is unchanged. If it would need a change for this judge, `ports/ch24.md` says it needs new held-out answers from Ana.

**Never a deduction:** skipping the open-weight judge, skipping the live step, counts that differ from the Claude judge's, and a different mapping, as long as nothing but a plain pass becomes `correct`. If you ran the open-weight judge, a small judge often agrees on passes and misses fails: that is a finding, not a mistake.
