
### The reference end state (`ch25`)

This copy is Lab 25's reference end state: the files the lab's five tasks write, built from the lab page with no key and **not yet run live**. `../README.md` lists every choice made, and what a run must still supply.

| Command | What it does |
| --- | --- |
| `npm run test:output`, `npm run test:output:py` | The extraction's own tests: the value checks, what is sent, `get_invoice` and the three gates. Two fixture tests are skipped until their recordings exist |
| `npm run test:port` | The OpenAI port's tests, from the fixtures in `tests/fixtures/openai/extract/` |
| `npm run eval` | The suite on replay. Until a run is recorded it stops and says so (exit 2) |
| `npm run eval -- --live --cases x14` | One case live. `--live` alone runs the whole suite: 32 extraction requests, two for each of the 16 invoices |
| `npm run schema:probe` | Task 3, step 3: one live request with the full schema, ranges included, to see the API's 400 |

| Path | What |
| --- | --- |
| `prompts/extract-invoice.v2.md`, `v3.md` | Version 2 changes one sentence of version 1. Version 3 no longer asks for JSON. `src/extract/extract-invoice.ts` names the version it loads |
| `schemas/invoice-extraction.schema.json` | The full schema, with 14.5's ranges. The code checks every answer against it |
| `src/extract/api-schema.ts` | Builds what is sent, with every range and length rule stripped |
| `src/extract/get-invoice.ts` | The strict tool, its result as one JSON string, and the check that it was called |
| `src/extract/validate.ts` | The five value checks, in 25.9's order |
| `src/extract/gates.ts` | The three gates: the stop reason, the schema, the values. The only way to the due-date code |
| `src/extract/json-schema.ts` | The code's own check of an answer against the full schema |
| `py/brightline_ap/extract/` | The Python twins |
| `apps/portal/src/extraction.ts`, `apps/portal/src/pages.ts` | The morning job through the gates, and the report's count by gate |
| `ports/openai/extract/` | The same extraction on OpenAI's Responses API, through the same gates and the same validator |
| `data/golden/` | 42 cases, with INV-8340 as `x16`, and a threshold that asks for every case |
