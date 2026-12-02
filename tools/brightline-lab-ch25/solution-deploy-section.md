
## The extraction's gates (Chapter 25)

**Reference build, not yet run live.** No number here comes from a run.

Before the 7:10 session, the portal reads each new invoice with one Messages API exchange (`apps/portal/src/extraction.ts`). It is not a hosted session, because Managed Agents has no structured outputs.

| Part | Where |
| --- | --- |
| The rules | `prompts/extract-invoice.v3.md`, in the system prompt. A change is a new version file, a pull request and the whole suite |
| The task | The user turn: the invoice's name, and nothing else |
| The invoice's text | The result of the strict tool `get_invoice`, as one JSON string. Tool choice is `auto` |
| The shape | `schemas/invoice-extraction.schema.json`, sent in `output_config.format` with every range stripped (`src/extract/api-schema.ts`) |

Every answer passes three gates, in order, in `src/extract/gates.ts`. An answer that fails one is `needs_review`, with the gate and the reason, and waits for Ana Morales. It never reaches the due-date code.

| Gate | Stops | Sent again? |
| --- | --- | --- |
| `stop reason` | A decline, a cut answer, any stop the step never asks for, and an answer with no `get_invoice` call before it | A cut answer once, with a higher token limit. A decline never |
| `schema` | Text with no JSON value, and a shape the full schema refuses, ranges excluded | No |
| `values` | A range, a total that is not the subtotal plus tax, a vendor or a purchase order that is not in the tables, and terms of "other" | A wrong total, vendor or purchase order, at most twice. Never a range, and never "other" |

**The report's count by gate.** The portal's page shows, for the newest morning, how many answers passed all three gates and how many each gate stopped, with each stopped invoice's reason. Each invoice is in exactly one line: passed, or the first gate that stopped it. A decline is a normal response, so no error rate shows it. This count is the only place a week of declines would show.

**Migrations.** `apps/portal/migrations/0006_extraction_gates.sql` adds the gate to each extraction, and `known_records`, the vendor ids and purchase order numbers the value checks read. Nothing fills `known_records` yet: see the end state's README.

**Checks with no key.** `npm run test:output`, `npm run test:output:py`, `npm run test:port`, `npm run test:eval`, `npm run test:portal`, `npm run typecheck`, `npm run typecheck:portal`.
