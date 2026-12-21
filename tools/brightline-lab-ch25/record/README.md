# Recording Lab 25's runs

Nothing is recorded yet. This folder says how each recording will be made, once an `ANTHROPIC_API_KEY` is in the environment and the editor has said yes. Until then every place a recording goes holds a README or a `note` with TODO(run), and `"recorded": false`.

Never write a recording by hand, and never copy a test's in-memory response into a fixture folder. A fixture that must be scripted says `"scripted": true` and "SCRIPTED, NOT RECORDED" in its own file, as the three the kit ships do. `build_lab25.py check` fails on a fixture that holds a response and says neither.

**Lab 24's recordings come first.** The suite's replay set, `tests/fixtures/eval/`, is Lab 24's (`../../brightline-lab-ch24/record/README.md`). Lab 25's setup step replays it, and its red extraction answer is the source of `wrong-total.json`.

All commands run in the end state, `../end-state/brightline-ap`, with the key in `.secrets/anthropic.env`. Each run's model, date, prices and cost go in its manifest. No cost is known yet: TODO(run).

| # | Recording | Goes to | Command | Tries |
| --- | --- | --- | --- | --- |
| 1 | INV-8340 on the first prompt. It must come back as "Net 30 days" by itself | `tests/fixtures/extract/inv-8340-morning.json` | `npx tsx ../../record/record-fixtures.mts morning` | Up to 5 |
| 2 | The red case alone on the revised prompt | The key's Task 1, check 6 | `npx tsx scripts/eval-live.ts --out /tmp/x14 --first-prompt prompts/extract-invoice.v2.md --cases x14 --no-judge` | 1 |
| 3 | The 15 extractions on the revised prompt | `tests/fixtures/extract/v2/` | `npx tsx scripts/eval-live.ts --out tests/fixtures/extract/v2 --name extract-v2 --first-prompt prompts/extract-invoice.v2.md --cases x01,x02,x03,x04,x05,x06,x07,x08,x09,x10,x11,x12,x13,x14,x15 --no-judge` | 1 |
| 4 | The broad rewrite. It must fix one case and break two | `tests/fixtures/revisions/broad-rewrite/` | Write `extract-invoice.broad.md` there, then the same command with `--first-prompt` naming it, and `diff -u prompts/extract-invoice.v1.md <it> > rewrite.diff` | Up to 3 rewrites |
| 5 | The full schema with its ranges, for the 400 | The key's Task 3, check 3 | `npm run schema:probe` | 1 |
| 6 | The 16 cases under the enforced schema, with `get_invoice` | `tests/fixtures/extract/v3/`, and the 16 extractions of `tests/fixtures/eval/` | `npx tsx scripts/eval-live.ts --out tests/fixtures/extract/v3 --name extract-v3 --cases x01,...,x16 --no-judge` | 1, 32 requests |
| 7 | A cut answer whose text still parses | `tests/fixtures/output/max-tokens.json` | `npx tsx ../../record/record-fixtures.mts max-tokens` | Up to 3 |
| 8 | The wrong total | `tests/fixtures/output/wrong-total.json` | `npx tsx ../../record/record-fixtures.mts wrong-total`: no request. It puts the recorded red reply of `tests/fixtures/eval/extractions/x14.json` into a response of the new shape, and the file says where it came from | 0 |
| 9 | The 16 cases on OpenAI | `tests/fixtures/openai/extract/` | `npx tsx scripts/eval-live.ts --out tests/fixtures/openai/extract --name openai-extract --sdk openai --cases x01,...,x16 --no-judge` | 1 |
| 10 | The morning report of April 19, for the count by gate | The key's Task 4, check 6 | Not built: nothing fills the portal's `invoice_inbox` yet (Lab 24's P11) | |

After the recordings:

1. Check each story condition by reading the recording, never by editing it: the morning answer holds "Net 30 days"; the broad rewrite turns `x14` green and two others red; the cut answer parses. If a condition does not come out in the tries above, script that fixture, mark it in the file, and tell the editor, so the page can say so (decision E10).
2. Replace every TODO(run) in the keys and in `ports/ch25.md` with the recorded number, and set each manifest's `recorded` to true.
3. Take the `skipIf` off the two fixture tests in `tests/output-gates.spec.ts`, and the two `pytest.skip` lines in `py/tests/test_output.py`.
4. Change `verify-tags.sh` and `build_lab25.py check` to expect the recordings.
