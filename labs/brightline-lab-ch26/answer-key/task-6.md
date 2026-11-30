# Lab 26, Task 6: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 26 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch26/build_lab26.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch26.md`.

**Your prediction, if it matched:** TODO(run). The page gives no answer for Codex, because the vendor's pages do not say. For Claude Code and OpenCode, the documented behavior is that the instruction file is back after a compaction, so the run with the rule in the file is the one expected to pass.

**What good looks like:** four rows, two for each harness, each with the check's count. For Claude Code, the documented behavior is that the `CLAUDE.md` at the project's root is put back from disk after a compaction. For OpenCode, the documented behavior is that "the current versions of your instruction files become the session's baseline" after a compaction. For Codex, the vendor's pages do not say, so your rows are the only evidence. On both, write what the check said, and do not correct a row to match what you expected. If a run with the rule in `AGENTS.md` fails the check, that is a finding. Record it with the harness's version.

**Today.** This task needs no API key. Codex and OpenCode play the worker from `sessions/month-end-tool-results.jsonl`, which holds every tool result of the scripted session: 62 calls for 20 invoices. They were made by the practice connector's own code, with no model call. No session of this task has been run, on either harness.

**Checks.**

1. Four rows are in `ports/ch26.md`, or two without OpenCode: the harness and its version, the date, where the rule lived, and how many invoices passed the check after the compaction. Every count: TODO(run).
2. In each run you compacted the session yourself, with the tool's own command, when the agent said it was halfway: after 10 of the 20 invoices.
3. In run one, the rule was only in the request you typed. In run two, the sentence from Task 2 was in `AGENTS.md`, and the session was a fresh one.
4. `AGENTS.md` changed by your approval: the agent showed the diff and waited. The sentence is "Every invoice that a review calls a problem carries its own policy line."
5. The review was written to a file, and the review check from Task 1 ran on it. The verdict is the check's, for each invoice.
6. For Codex, the vendor's pages do not say whether `AGENTS.md` is read again after a compaction, so your rows are the only evidence. The prediction's answer for Codex: TODO(run).
7. Whether half of the scripted session fills enough of a coding agent's window for its summary to drop anything is not tested. The 10 `find_vendor` results of the first half are about 31,000 tokens by the kit's estimate. TODO(run).
8. Finish: `README.md` and `docs/deploy.md` name the review check, the progress file, the cut at the tool, the clearing, the summary's instructions and the subagent. Both reviews ran. The tag `ch26` passes every test that needs no key, from a clean clone.

**Never a deduction:** a row that fails with the rule in `AGENTS.md`, recorded as it was, with the harness's version; skipping the OpenCode part, which is advanced; and a run in which nothing was dropped after the compaction, recorded as it was.
