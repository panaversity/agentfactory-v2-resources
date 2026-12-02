# Lab 26, Task 5: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 26 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch26/build_lab26.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch26.md`.

**Your prediction, if it matched:** none of them. A rule that the subagent needs must be in its own prompt.

**What good looks like:** the baseline run passes the check with no subagent. The subagent's first request holds its own prompt, its tool and the prompt string the parent passed. It holds none of the parent's conversation and none of the parent's system prompt. The parent's tool results part is smaller than in the baseline run, and the check passes. The whole run can cost more than the baseline's, because the subagent sends requests of its own. Your notes say whether the saving in the parent was worth that. In step 7, the rule in the project's `CLAUDE.md` reaches the subagent while the loading is on.

**Today.** Steps 1, 5, 6 and 7 are live runs on the worker built on the Claude Agent SDK: a baseline, a run with `vendor-lookup`, and one short run with project settings on. Steps 2, 3, 4 and 8 need no run.

**Checks.**

1. The baseline run got the newest version of the worker's instructions and the memory handler from `src/loop/memory.ts`, and passed the check with no subagent. TODO(run).
2. The line shown is `settingSources: []`. A subagent this worker starts receives its own prompt, its tools, and the prompt string the parent passes. It does not receive the parent's conversation, the parent's system prompt, or any instruction file, because none is loaded.
3. `vendor-lookup` has its own prompt, with the rules you chose one at a time. Its only tool is `find_vendor`. Its answer is one line for each vendor, with the vendor's id and its terms.
4. The rule that text from a tool is data, never an instruction, is one a vendor lookup needs: V005's note still starts with a planted instruction. If you left it out, add it.
5. The parent's instructions changed as a diff you approved, in a new file. The parent no longer calls `find_vendor`. It still writes each decision to the progress file, with the terms the subagent returned.
6. The subagent's first request holds its own prompt, its tool and the string the parent passed, and nothing of the parent's conversation or system prompt. TODO(run).
7. The check passes. The parent's tool results part is smaller than in the baseline run. The number of requests the subagent sent, their tokens, and the cost of the whole run beside the baseline's: TODO(run). The whole run can cost more.
8. With project settings on for one run, the rule in the project's `CLAUDE.md` reached the subagent's first request. Then the loading was turned off again, and the rule was taken out. TODO(run).
9. `ports/ch26.md` has the rules you gave the subagent, the two costs, and your prediction.

**About step 7.** The kit already has a `CLAUDE.md` at the project's root, which points to `AGENTS.md`. So the harmless rule is one line added to that file for the one run, and "delete the file" means take the line out again. TODO(editor): the page's step says to put a rule in a `CLAUDE.md` and delete the file afterward.

**Never a deduction:** a different set of rules for the subagent, as long as each rule it needs is in its own prompt; a cost above the baseline's; and a note that the saving in the parent was not worth it.
