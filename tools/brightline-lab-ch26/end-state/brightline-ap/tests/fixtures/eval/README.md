# The suite's replay set: not recorded yet

TODO(run): this folder is the place for the suite's recorded answers, and it holds none yet. No run has been
made, because a run needs an API key and none was used to build this kit. Nothing here is scripted or written
by hand. Until the run is recorded, the suite has nothing to replay, and it says so.

When it is recorded it holds one **run folder**, in this shape. Every run folder in the repository has the
same shape: this one, `tests/fixtures/broken-prompt/`, `tests/fixtures/new-case/`, `tests/fixtures/openai/`,
`data/golden/runs/` and the runs you make yourself in `eval/runs/`.

| Path | Holds |
| --- | --- |
| `manifest.json` | `recorded` (true only for a real run), `name`, `commit` (the commit whose answers these are), `recorded_on`, the worker's model and prompt file, the extraction's model and prompt file, the judge's model and the rubric's commit, and the prices read on that day |
| `extractions/<case>.json` | One a case: `case`, `invoice`, `reply` (the model's reply text, exactly as it came back), `stop_reason`, `usage` |
| `answers/<case>.json` | One a question: `case`, `question`, `request` (the instructions, the prompt and the tool names the code sent), `steps` (each tool call and its result, in order), `answer`, `stop`, `turns`, `cost_usd` |
| `verdicts/<case>.json` | One a question, once the judge has read it: `case`, `reply` (the judge's reply text, exactly as it came back) |

The suite parses `reply` again on every replay, with the same code that reads a live reply. So a recorded
reply that does not parse is refused on replay as it was live.

**What records it.** The 15 extractions are one Messages API call each. The 25 answers come from Lab 22's
SDK worker (`src/sdk/claude-agent.ts`) on the practice connector, with the instructions of
`agents/ap-worker.md`, and not from the hosted worker: the hosted worker has not been run live. One of the
15 extractions must have read its total as the subtotal by itself. The authors' scripts are in the labs
repository, in `tools/brightline-lab-ch24/record/`.
