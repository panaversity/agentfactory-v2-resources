# Lab 26, Task 1: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 26 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch26/build_lab26.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch26.md`.

**Your prediction, if it matched:** it passed. One citation anywhere in an answer satisfies the instructions' sentence, and "for each" was Dave's.

**What good looks like:** `citesPolicyLine()` passes Friday's review. It asks whether a citation is there, and the first invoices carry one. The new check fails the review. Its three tests pass. In the table of step 5, every failure sits together at the end of the run, and no invoice before them fails.

**Today.** Friday's run, `traces/month-end-drift.jsonl`, is **not recorded yet** and is not in the kit. Steps 1, 2 and 5 read it, so they wait: `npm run replay -- traces/month-end-drift.jsonl` stops with exit 2. Steps 3, 4 and 6 need no run, and you can do them now. The three fixtures are yours to make from `data-month-end/` and `docs/policies/`: they are fixtures made by script, not recordings, and their folder should say so.

**Checks.**

1. The sentence quoted from the worker's instructions is "When you state a policy rule, cite the line the policy tool returned, such as (po-matching.md:5)." It is in `prompts/ap-worker.v2.md` and in `agents/ap-worker.md`. Neither file says "for each".
2. `citesPolicyLine()` is in `src/rules/cites.ts`. It returns true when one citation written `(file.md:N)` is anywhere in the text. Its result on Friday's review: TODO(run). The page expects it to pass.
3. The new check is in `src/hosted/check-triage.ts`, beside the morning triage's check, and it is plain code: no import of an SDK, no request, no model call. It reads a run's events.
4. It fails a review for three things, and for nothing else: an invoice that `list_open_invoices` returned has no entry; an invoice the review calls a problem has no policy line written `(file.md:N)`; a policy line in an entry was not returned by `search_policy` in that run.
5. It returns its failures in plain words, one line for each invoice. An invoice with two things wrong still gets one line.
6. It reads the open invoices from every page of `list_open_invoices`. On April 30 there are 20 open invoices in `data-month-end/`, $58,926.13 in all, on two pages of 10. TODO(editor): which invoices are open on April 30 is a proposal (the facts file, O26.1).
7. Three fixtures are in `tests/fixtures/review/`, made from the lab's data: one review that passes, one with a problem invoice that has no line, and one with a line that `search_policy` never returned. Three tests pass, one for each.
8. It does not judge whether a decision is right. An invoice the review calls "ok" needs no line.
9. On Friday's run: how many invoices fail, of how many, the turn of each decision, and whether every failure sits together at the end. All TODO(run).
10. `ports/ch26.md` has your prediction, what the old check said, and what the new check said.

**Never a deduction:** a different name for the function or the fixtures, more tests than three, a line accepted with or without its folder (`po-matching.md:9` or `docs/policies/po-matching.md:9`), and steps 1, 2 and 5 left for the day Friday's run is recorded, as long as `ports/ch26.md` says so.
