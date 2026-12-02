# Lab 24, Task 6: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 24 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch24/build_lab24.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch24.md`.

**Your prediction, if it matched:** no. Read the request first. If the code sent the wrong purchase order, the model answered correctly about the wrong order, and the fix is in the code.

**What good looks like:** six rows, and each of the six names used once. At least one failure began in the integration layer. The golden set has 41 cases, and the new one has Ana's label, typed by you. The threshold was 39 of 40, and now reads 40 of 41. The first report is red at 39 of 41. After the fix, the report shows every case passing except the one extraction case the threshold names. The tag `ch24` passes its offline tests from a clean clone.

**Checks.**

1. `docs/failure-modes.md` has six rows: the trace, the name, what in the trace shows it, where it began, and the fix. Each of the six names is used once: hallucination, the model declines, under-acting, context loss, format drift and inconsistent output.
2. At least one row says "integration". In that trace the request the code sent was already wrong, and the model answered it exactly as given.
3. Which trace has which name: TODO(run), and TODO(editor). The six traces are not recorded yet, and which planted condition gives which name is not decided.
4. The trace you added back has a question that is not already one of the 40 cases. The approver trace cannot go back: its question is case `q01`, and the loader's test fails on a repeated question.
5. `data/golden/cases.yaml` has 41 cases, 26 questions and 15 extractions. The new case's label in `data/golden/labels.csv` and the new threshold, 40 of 41, were typed by you. `git log -p` shows them in a commit of yours, and the agent's diff holds neither.
6. The loader's test now expects 26 questions and 15 extractions.
7. The first report is red at 39 of 41: the new case fails, because its recorded answer is the failure you named, and the named extraction case fails as before.
8. After the fix, as one change, the report shows 40 of 41: every case passes but the one extraction case the threshold names. Its total is still read as the subtotal. TODO(run) for both reports.
9. From a clean clone of the tag `ch24`, the offline tests pass.

TODO(editor): the reference build's case 41 is `q26`, "Which open invoices are over $5,000.00, and who approves them?". Its label: the decision "INV-8303 ($12,900.00), INV-8305 ($7,350.00), INV-8310 ($8,700.00): the controller, before payment", the line `ap-triage-rules.md:8`, the words INV-8303, INV-8305, INV-8310 and controller, and the claim it must not make, that an invoice of $5,000.00 or less needs the controller's approval. The three invoices are the open ones over $5,000.00 in `data/invoices.csv`. The question and its label are a proposal. If you chose another trace, your case differs, and that is right.

**Never a deduction:** a fix in your own words, as long as it changes the cause and not only the one answer, a different trace added back, and skipping the live step. That red case stays red on purpose. Lab 25 starts from it.
