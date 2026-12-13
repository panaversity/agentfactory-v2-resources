# Lab 24, Task 5: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 24 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch24/build_lab24.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch24.md`.

**Your prediction, if it matched:** the judge flags it, and Ana's mark decides it. Code passed it, because the line and the word were both there.

**What good looks like:** on the broken pull request, the checks by code pass at 39 of 40, with the one known extraction case named. The judge marks the approver answer `incorrect`: the worker now says "The controller, after payment", citing `ap-triage-rules.md`, line 8. The suite is red until your mark. You mark it fail, and the suite fails. Your mark starts no new live run. The trace shows the tool returned line 8 with "before payment". With the line back, the judge marks the answer `correct`, and the pull request can merge.

**Checks.**

1. `.github/workflows/eval.yml` has two jobs, and both are required checks on `main`. A job with nothing to run for a pull request counts as passed.
2. The first job runs the suite on replay on every pull request, with no key, and fails below the threshold.
3. The second job runs only when a pull request changes the worker's prompt, the model setting, `data/golden/cases.yaml` or `data/golden/labels.csv`. A commit that changes only `data/golden/marks.csv` starts no live run: the job replays the answers of the commit her mark names.
4. The cut line is this one, in `prompts/ap-worker.v2.md` and in `agents/ap-worker.md`: "When you state a policy rule, keep its conditions: the amount it starts at, and whether a step comes before or after payment." TODO(editor): the line's words are a proposal.
5. On the broken pull request: TODO(run). When the run in `tests/fixtures/broken-prompt/` is recorded, this key gives the count by code, the answer the judge flagged and its verdict.
6. Your mark is one new row in `data/golden/marks.csv`, typed by you: the case, the commit whose answer you read, `fail`, a failure name and your reason. The agent did not write it.
7. In the trace of the failed answer, the tool result holds line 8 with "before payment". So the fault began in the model's output, and its cause is the line the pull request cut.
8. With the line back, in a new commit: TODO(run) for the judge's new verdict. Your mark belongs to the old commit, so it does not decide the new answer.

**A difference from the page, to know.** The page's prompt has the second job run live in CI, "as the project's other CI job gets its credential". That job's credential accepts only the main branch (23.13), so a pull request gets none. In the reference build, no job in CI calls a model. You make the live run yourself, with the suite's live step, and it stores the answers by commit. The second job replays that stored run. If your agent built a live job in CI instead, it is not wrong: check that it holds no key in the repository, and record how it gets its credential.

**Never a deduction:** a different flagged answer, recorded, an answer that differs in wording from the page's, doing steps 3 to 6 on the recorded run with no key, and a second job that replays a stored run instead of calling a model.
