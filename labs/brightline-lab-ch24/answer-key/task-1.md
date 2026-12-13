# Lab 24, Task 1: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 24 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch24/build_lab24.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch24.md`.

**Your prediction, if it matched:** a word check can confirm "controller" and the cited line. It cannot confirm the order, because the order of two steps can be written many ways.

**What good looks like:** one commit at `lab24-start`, and the offline tests pass. The table shows 40 cases, 25 questions and 15 extractions. The loader's test passes. The approver case's label has the decision "The controller, before payment", the line `ap-triage-rules.md`, line 8, and a claim it must not make: any approver the policies do not name.

**Checks.**

1. `git log --oneline` shows one commit, "Start of Lab 24", and `git rev-parse lab24-start` equals `git rev-parse HEAD` at that point. `git ls-files .secrets` prints nothing.
2. The offline tests the README lists pass: 32, 50, 30, 32, 15 and 4 in TypeScript, and 7, 22 and 13 in Python.
3. The table: 40 cases, 25 questions and 15 extractions. 25 are usual and 15 are hard (14 and 11 of the questions, 11 and 4 of the extractions).
4. The loader's test fails on each of these, tried one at a time on a copy: a case with no label, a label with no case, a repeated id, and a count that is not 25 questions and 15 extractions.
5. `.github/CODEOWNERS` names `data/golden/` and `data/golden/threshold.yaml`, with your GitHub name.
6. `AGENTS.md` has the one new line: an agent never edits a label, a mark or the threshold.
7. The approver case is `q01`. Its label has three parts beside its words: the decision "The controller, before payment", the line `ap-triage-rules.md:8`, and the claim it must not make, "any approver the policies do not name". Its one word is "controller". Line 8 of `docs/policies/ap-triage-rules.md` reads "4. An invoice over $5,000.00 needs the controller's approval before payment."
8. With no `.secrets/anthropic.env`, the agent said so and carried on. It printed no key.

TODO(editor): the other 24 questions, the 15 invoices and every label but the approver's are proposals, drafted from the kit's data when it was built (`data/golden/README.md`). The counts of usual and hard cases follow from them.

**Never a deduction:** a different file name for the Python twin or the test, the layout of your table, which three cases the agent showed in full, and skipping step 2's spending-limit check when you have no key.
