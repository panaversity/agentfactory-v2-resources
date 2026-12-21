# Lab 26, Task 2: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 26 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch26/build_lab26.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch26.md`.

**Your prediction, if it matched:** the instructions' sentence. Dave's was in the turns that the summary replaced.

**What good looks like:** tool results are the part that grew. The trace holds one removal, a summary, and the first failing invoice comes straight after it. The summary states the task and leaves out "with the policy line for each". In your table, the rule against paying lived in the instructions, and the worker kept it to the end. "For each" and the decisions lived nowhere else. The tool results lived in the connector. The name is context loss, and the cause is removal. On the live run a summary still arrives, and the check passes on every invoice. The progress file opens with Dave's sentence and has one line for each invoice, with a policy line on each problem. The tokens are not lower than Friday's, because nothing has been cut yet.

**Today.** Steps 1 to 5 read Friday's run, which is **not recorded yet**. Steps 6 to 8 need no run. Steps 9 and 10 are a live run: one session, a $1.00 budget, about 80 requests with the memory tool's calls. The kit's sizing, an estimate with no model call, is in check 2.

**Checks.**

1. Tokens by part come from each turn's own `usage`, with all three input fields added: `input_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens`. `npm run replay -- <trace> --parts <turns>` prints them. The split by part is an estimate from characters, and the output says so. The four moments' numbers: TODO(run).
2. The part that grew is the tool results, and the tool is `find_vendor`: in `data-month-end/` it returns the AP team's note on the vendor, and each note is about 12,200 characters. By the kit's estimate, at 4 characters a token, the 20 `find_vendor` results are about 63,000 of the session's 77,000 input tokens, and the 50,000 trigger is reached at about turn 40, after 12 invoices. These are estimates, not a run's counts: TODO(run). TODO(editor): the notes' words and length are a proposal (the facts file, O26.2).
3. `npm run replay -- <trace> --removals` lists one removal, a summary: its turn, and the tokens before and after. The first invoice the check fails comes straight after it. The turn and both counts: TODO(run).
4. The summary's text states the task and leaves out "with the policy line for each". Its exact words: TODO(run).
5. The table of step 4. The rule against paying: a rule, in the worker's instructions ("You can read, but you cannot pay, approve or change anything"). "With the policy line for each": a rule, nowhere else. The decisions so far: the state of the work, nowhere else. Each tool's results: evidence, in the connector.
6. The name is context loss (24.7). The cause is removal, the second of 26.1's two causes.
7. The sentence went into a new file, `prompts/ap-worker.v3.md`, and `prompts/ap-worker.v2.md` is unchanged. `npm run agent:build` then rebuilt `agents/ap-worker.md`, and `npm run agent:build -- --check` passes. You approved the diff before the file was written.
8. `src/loop/memory.ts` maps `/memories` to one folder for one person and one company under `data/memory/`. Two tests pass: a path that climbs out of the folder is refused, and one person's run never reads another person's folder. `git status` shows nothing under `data/memory/`: `.gitignore` names it.
9. The progress file's lines went into the instructions as a second diff, in the next version's file.
10. The live run kept Friday's trigger, 50,000 input tokens, from `sessions/month-end.config.json`. A summary still arrived, and the check passed on every invoice. The progress file opens with Dave's sentence, word for word, and has one line for each invoice. The turn of the summary, the tokens by part and the cost, beside Friday's: TODO(run).

**The memory folder's owner.** The kit's reference build uses company `org_brightline` and person `dave`. TODO(editor): no page says whose folder the review's progress file is in.

**Never a deduction:** a different sentence in the instructions with the same meaning, one new version or two for the two diffs, a different folder layout under `data/memory/` as long as one person at one company gets one folder, and tokens a little above or below Friday's.
