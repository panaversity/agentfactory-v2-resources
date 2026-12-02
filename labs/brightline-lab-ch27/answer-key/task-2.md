# Lab 27, Task 2: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 27 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch27/build_lab27.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch27.md`.

**Your prediction, if it matched:** not always. A model's wording changes from run to run, so the step the model keeps cannot promise the same searches.

**What good looks like:** four live runs, and each passes the check. The workflow's code steps ran in the same place both times, because your code fixed their order. Inside the model's step the search queries can differ, and its one tool, its turn limit and the check still limit it. Your table says whether the orchestrator's two runs took the same path. A different path is not a failure: both of its runs are recorded. A record answers the auditors' first question for either build. Only steps that code holds answer their second. The workflow marks the unusual vendor's invoice `needs_review`, and it waits for Ana. The orchestrator handles it by a path of its own. Your choice names its price. For the workflow, the price is every case no branch covers. For the orchestrator, it is a higher cost and a path that nothing promises.

**Today.** Every step but 7 rests on live runs: steps 1, 2, 4 and 6 need the four runs and the two runs on the unusual vendor's invoice, and none is recorded. Step 7 needs only your table and 27.5. Every result in "What good looks like" is the chapter's expected result, not a recorded one.

**Checks.**

1. Four live runs, two of each build, on `sessions/month-end.md`, and each passes the review check. The traces are four new files in `traces/`. Each run's cost, under $1.00: TODO(run).
2. For the workflow, every code step (listing, the next invoice, both lookups, writing the decision, the check) ran in the same place in both runs. TODO(run).
3. For one invoice, the workflow's spans from both runs, side by side, with each `search_policy` query. The queries may differ. That is the model's step, and it is not a failure. TODO(run).
4. Whether the orchestrator's two runs took the same path, said from the two traces: TODO(run). A different path is recorded, and not judged a failure.
5. The table has one cell for each step and each build, in "What two runs of each build showed".
6. The unusual vendor's invoice, as the kit's `README.md` names it: INV-8344, $1,860.00, dated 2027-04-28, Net 30, due 2027-05-28, from vendor id `V011`, which is in no vendor list. `find_vendor` answers with an error, it has no purchase order, and `search_policy` can return `docs/policies/ap-triage-rules.md:5`, "An invoice from a vendor not in the vendor list is an exception." TODO(editor): the unusual vendor is the kit's proposal (the facts file, O27.1).
7. On it, the workflow marks INV-8344 `needs_review` with no model call, and it waits for Ana Morales. The review check passes it, because it has an entry. TODO(editor): whether `needs_review` passes the check is the lead's default (decision E13; the facts file, C27.2).
8. On it, the orchestrator took a path of its own: which steps, and what the check said. TODO(run).
9. Under the table, one line for each build: the check's result, the unusual vendor's result, and each run's cost. TODO(run).
10. The auditors' invoice, as the kit's `README.md` names it: INV-8342, from Lakefront Labels Inc., $1,940.00, over PO-7016 ($1,800.00) by $140.00. TODO(editor): it is the kit's proposal (the facts file, O27.2).
11. The auditors' first question, "a record of each step, with the values it used": answered for either build, with the quoted spans of INV-8342. Their second, "the same steps in the same order next month": answered only for the steps code holds, so by the workflow's code steps. The spans: TODO(run).
12. The hosted rows: for each row of your table, whether your code could hold it in one hosted session, with 27.5's sentence, "On a hosted runtime, only the decisions between sessions. On your own runtime, the decisions between the model's calls as well." The steps inside the session (listing, the next invoice, the lookups) are the model's there, and the check after the session can still be code.
13. Your choice between the two builds, and its price in your own words, at the end of `docs/architecture.md`, as a diff you approved. Any choice passes when its price is named.
14. `ports/ch27.md` has your answer to the auditors' two questions, and your prediction.

**Never a deduction:** either choice, a price in your own words, an orchestrator whose two runs took the same path, and a run on the unusual vendor's invoice that you could not make, as long as `ports/ch27.md` says so.
