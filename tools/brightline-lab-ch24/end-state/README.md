# Lab 24's reference end state

`brightline-ap/` is the repository as it stands after a reader finishes every task of Lab 24. Lab 25's kit starts from it. It is in no zip, and no learner sees it.

**It is a reference build, and it has not been run live.** It was written from the lab's page with no API key. No model was called, no answer is recorded, and no person or agent has worked the tasks. It passes every offline check, and that is all it claims. Every figure a run must supply is blank, with TODO(run).

`python3 -I ../build_lab24.py end-state brightline-ap` rebuilds it: the kit, with `../solution/` laid over it, case 41, and the threshold at 40 of 41.

## Every choice made here

Each is a proposal for the editor (`../NOTES.md`, P1 to P12), or follows a decision (E1 to E7).

| Choice | What was chosen |
| --- | --- |
| The suite's entry | `npm run eval`, and `npm run eval:py` for the Python twin. Exit 0 green, 1 red, 2 when no run is recorded |
| The run folder | One shape everywhere: `manifest.json`, `extractions/`, `answers/`, `verdicts/` (`tests/fixtures/eval/README.md`) |
| Checks by code | An extraction: the schema, then each of eight fields against Ana's value. A question: her line is cited and her words are there. A label with no line: the answer cites none |
| The threshold | `data/golden/threshold.yaml` holds the count and names the one case allowed to fail. The suite is red at the count too, when the failing case is another one |
| The judge | Two fields, `explanation` then `verdict`. Anything else parses to `unknown`. Its model is in `src/eval/judge.config.json`, and it refuses the worker's model |
| Ana's marks | Keyed by case and commit. A mark for an old commit does not decide a new answer |
| CI (E6) | `.github/workflows/eval.yml`: `replay` on every pull request, and `stored-run`, which replays `eval/runs/<commit>/`. No job calls a model, and no key is in any repository |
| The live step (E4) | `scripts/eval-live.ts`: Lab 22's SDK worker on the practice connector, with the instructions of `agents/ap-worker.md`, at 10 cents a session. Never the hosted worker |
| The worker's prompt (E3) | `prompts/ap-worker.v2.md`, built into `agents/ap-worker.md`. The kit's fix after Task 6 is not written: it depends on the recorded failure |
| Extraction in the portal | `apps/portal/src/extraction.ts`, a cron at 11:00 UTC on weekdays, and the tables `invoice_inbox` and `invoice_extractions` |
| Case 41 (E7) | `q26`, a question. 26 questions and 15 extractions, 40 of 41 |
| Task 7 | `ports/openai/`: a Promptfoo config that reads the golden set, with the suite's checks by code |

## Not here

- Any recording, Ana's marks, `data/golden/split.yaml`, and the six traces. `prompts/judge-rubric.md`, `docs/judge-calibration.md`, `docs/failure-modes.md` and `ports/ch24.md` are there as drafts with the run's figures blank.
- The fix for case 41's failure, and so a green report. `npm run eval` exits 2 today.
- A run of Promptfoo. It is not a pinned package, and its config has never been run.
- Anything that fills `invoice_inbox`.
- The tag `ch24`. Lab 25's builder makes the first commit.
