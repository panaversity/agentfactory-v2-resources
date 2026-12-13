# Recording Lab 24's runs

Nothing is recorded yet. This folder says how each recording will be made, once an `ANTHROPIC_API_KEY` is in the environment and the editor has said yes. Until then every place a recording goes holds a README with TODO(run), and a manifest with `"recorded": false`.

Never write a recording by hand, and never copy a test's in-memory run into a fixture folder.

All commands run in the end state, `../end-state/brightline-ap`, with the keys in `.secrets/` and the practice connector running (`npm run connector:practice`).

| Recording | Goes to | Command |
| --- | --- | --- |
| The replay set: 15 extractions, 25 answers, 25 verdicts | `tests/fixtures/eval/` | `npx tsx scripts/eval-live.ts --out tests/fixtures/eval --commit <commit> --name replay` |
| Ana's first marked run | `data/golden/runs/recorded-own/` | The same, `--name recorded-own --no-judge` |
| Her second, on the weakened prompt | `data/golden/runs/recorded-weak/` | The same, `--name recorded-weak --no-judge --instructions <the weakened prompt>` |
| The broken prompt, and the line restored | `tests/fixtures/broken-prompt/broken/` and `restored/` | The same, with the line cut, then back |
| Case 41, before and after the fix | `tests/fixtures/new-case/` | The same, `--cases q26` |
| Task 7's answers | `tests/fixtures/openai/` | The same, `--sdk openai --no-judge` |
| The six traces | `traces/failure-modes/trace-1.json` to `trace-6.json` | One run a condition in `traces.yaml` |

After the first recording:

1. The editor, as Ana, marks the 40 answers of the two marked runs in `data/golden/marks.csv`. An agent never writes a mark.
2. Check that one of the 15 extractions read its total as the subtotal by itself. If none did, or another invoice did, the red case changes (NOTES.md, P4): do not edit a reply to make it so.
3. Write the kit's first rubric from Ana's calibration fails only, record the judge under it, and put the verdicts beside the answers.
4. Replace every TODO(run) in the keys with the recorded number, and set each manifest's `recorded` to true.

Each run's cost goes in its manifest. No cost is known yet: TODO(run).
