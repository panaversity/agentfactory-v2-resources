# Lab 25, Task 2: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 25 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch25/build_lab25.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch25.md`.

**Your prediction, if it matched:** yes. The model reads the whole prompt each time, so a change in one sentence can change an answer that has nothing to do with it.

**What good looks like:** on your prompt, 41 of 41 cases pass, and no row went from green to red. The broad rewrite turns the red case green and turns two other cases red. Each of the two rested on a sentence that the rewrite reworded while it fixed something else. Without the full run, that rewrite would have looked like a fix. The threshold now asks for every case, the check in CI is green, and you merged.

**Checks.**

1. The agent said the count before it sent anything: 15 requests, one for each extraction case. The 26 question cases replayed.
2. The table has 15 rows, `x01` to `x15`, each with its result before and after. TODO(run): the table. It must show `x14` going from red to green, and no row going from green to red. The total is then 41 of 41.
3. If a green case turned red on your run, you undid the change and proposed a narrower one. There is no second edit on top of a change that failed.
4. The broad rewrite. TODO(run): it is not recorded yet, so `tests/fixtures/revisions/broad-rewrite/` holds no prompt, no diff and no answers, and step 3 cannot be done. When it is recorded, the replay must show the red case green and two other cases red, and for each of the two, the old sentence it rested on. TODO(editor): the rewrite's words and the two cases are open (the facts file, O25.3). They come from the recording, and are never written by hand.
5. `data/golden/threshold.yaml` now reads `pass: 41`, `of: 41`, and names no case under `allowed_to_fail`. You typed the change: it is an owned file, and the agent only proposed it.
6. The pull request holds the new prompt version and the threshold, with the suite's report in its description. The suite's check in CI is green, and you merged, not the agent.

**Never a deduction:** skipping the live step, a different layout of the table, and a pull request that also carries Task 1's check and test.
