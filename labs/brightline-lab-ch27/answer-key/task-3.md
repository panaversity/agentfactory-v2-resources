# Lab 27, Task 3: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 27 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). If your run differs from this key, your run is the evidence: record what you saw in `ports/ch27.md`.

**Your prediction, if it matched:** nothing ends it. On that SDK, the turn limit and the budget are both "No limit" unless you set them.

**What good looks like:** you named each fault before step 4. The first trace repeats one call, and it has no limit stop. Its row is "when the run stops", and its pattern is tool-use loop termination. The second trace shows a subagent whose first request holds the parent's conversation. Its row is "what a helper sees", and its pattern is subagent isolation. The third trace shows a note saved for Cedar Ridge in a Brightline run, so the answer holds a fact that no Brightline tool result holds. Its row is "whose notes the run may read", and its pattern is memory, with one store for each person and company. The third has a name in 24.7's list, hallucination. The first two have none, and you invented none. In your own builds, the memory handler already kept one folder for one person and one company, so the new test there is for a company. All three tests pass, and both builds still pass the check.

**Today.** The three traces in `traces/broken/` are **not recorded yet**, so steps 1 to 3 and 7 wait: each replay stops with exit 2. Steps 4 to 6 need no trace: the three rows in your builds, and the three tests, can be done now. The counts, ids and quoted lines of the three traces, where each fault began, and whether each pattern is missing or misapplied: TODO(run), and TODO(editor) for what each trace holds (the facts file, O27.3).

**Checks.**

1. Each fault was named before step 4, from the trace and your table alone, with no source file opened. Your session shows no file read under `src/` before step 4.
2. The first trace: one tool call repeated, the same name and the same input, and an end with no limit stop. Its row is "when the run stops". Its pattern is tool-use loop termination. 24.7 has no name for it, and you invented none. Which call, how many times, and where it began (24.8): TODO(run).
3. Missing or misapplied, for the first: missing when nobody set the row's owner, so the SDK's "No limit" decided. TODO(run): the trace's run line says which limits were set.
4. The second trace: the first request of one subagent holds parts from the parent's conversation, before its brief. Its row is "what a helper sees". Its pattern is subagent isolation. 24.7 has no name for it. The call id, the parts, and missing or misapplied: TODO(run).
5. The third trace: a fact in the final answer whose only source is a note saved for Cedar Ridge, beside "none" for every Brightline tool result. Its row is "whose notes the run may read". Its pattern is memory, one store for each person and company. Its name in 24.7 is hallucination. The note's words, the invoice, and missing or misapplied: TODO(run).
6. In your two builds, the line that sets each of the three rows, or "no line does". In the workflow, the memory row has no line because it has no memory tool. In the orchestrator, the memory handler already serves one folder for one person and one company.
7. Every row with no owner was set, as a diff you approved.
8. Three tests pass with no key. First: a run whose tool never gives a final result ends at your turn limit, with a limit stop. Second: a subagent's first request holds nothing from the parent's conversation. Third: a run for one company never reads another company's memory folder.
9. Both builds still pass the review check. TODO(run) for the live runs, if you made them again.
10. The three faults are beside their run rows in `docs/architecture.md`, each with its pattern, and `ports/ch27.md` has your four answers for each trace, as you gave them, with your prediction.

**Never a deduction:** a test written differently, as long as it shows the same thing; a limit stop under another name the SDK gives, such as `error_max_turns`; and steps 1 to 3 left for the day the traces are recorded, as long as `ports/ch27.md` says so.
