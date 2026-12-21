
### The reference end state (`ch24`)

This copy is Lab 24's reference end state: the files the lab's seven tasks write, built from the lab page with no key and **not yet run live**. `../README.md` lists each file, every choice made, and what a run must still supply.

| Command | What it does |
| --- | --- |
| `npm run eval` | The suite on replay: the recorded answers in `tests/fixtures/eval/`, with no model and no key. Until they are recorded it stops and says so (exit 2) |
| `npm run eval -- --run <folder>` | The suite on another run folder, such as `eval/runs/<commit>/` |
| `npm run eval -- --live` | Calls the models, stores the answers in `eval/runs/<commit>/`, then marks them. It asks first |
| `npm run eval:py` | The Python twin, on replay |
| `npm run judge -- calibrate`, `npm run judge -- measure` | The judge beside Ana's marks: on the 30 calibration answers, and once on the 10 held-out ones |
| `npm run test:eval`, `npm run test:eval:py`, `npm run test:promptfoo` | The suite's offline tests |

| Path | What |
| --- | --- |
| `src/eval/golden.ts`, `run.ts`, `judge.ts`, `py/brightline_ap/eval/` | The loader, the suite and the judge, in both languages |
| `src/extract/extract-invoice.ts`, `prompts/extract-invoice.v1.md` | The extraction step and its prompt |
| `apps/portal/src/extraction.ts` | The morning job's first step: each new invoice read into fields before the 7:10 session |
| `prompts/judge-rubric.md`, `src/eval/judge.config.json` | The rubric, and the judge's settings |
| `.github/workflows/eval.yml` | The suite on every pull request, as two required checks |
| `docs/judge-calibration.md`, `docs/failure-modes.md` | Blank until a run fills them |
| `ports/openai/promptfooconfig.yaml` | The port |
