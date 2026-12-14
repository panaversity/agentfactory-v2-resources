# Task 1. Find the vendor

**Runtime packages, imported in five files** (all outside any adapter):

| File | Line | Imports |
| --- | --- | --- |
| `src/worker.ts` | 4 to 7 | `@earendil-works/pi-ai`, `@earendil-works/pi-durable`, `agents/harness/pi`, `agents/lifecycle` |
| `src/approvals.ts` | 2 and 3 | `@earendil-works/pi-durable` (the approval signal), `@earendil-works/pi-schema` |
| `src/recorded.ts` | 12 | `@earendil-works/pi-ai` (the recorded model) |
| `src/tools/index.ts` | 2 | `@earendil-works/pi-schema` (the tools' schemas) |
| `src/tools/recon-tools.ts` | 2 | `@earendil-works/pi-schema` |

The tools are the one that surprises most readers. Their logic is the company's, but their schemas are written in Pi's schema library, so the tools belong to a vendor until Task 3.

**A rule that lives only in a prompt.** `src/worker.ts`, line 119: Lahore Foods' prompt says "Never post an invoice over $1,500; send it to a person." The role contract Lahore Foods' worker uses, `ap-rc-3-lahore`, says `payment_per_invoice_usd: 2000`. So once Ana Morales approves a $1,800 invoice (every posting over $500 needs her), `authorize` lets the worker post it, although Lahore Foods wanted a person to post anything over $1,500. Only the model's obedience to its prompt stops that. A rule about money belongs in the role contract.

**A tool defined twice.** `lookup_invoice` in `src/tools/index.ts` (line 21) and again in `scripts/lookup.mjs` (line 11), written out "so the script needs no build". The copy already differs: it never checks whether the invoice is posted. Delete the script, or make it call the registry.

**Parts that are already bricks.** Labs 38 and 39 built three parts to a contract, so Task 1 only names them:

| Part | Its contract | Its test |
| --- | --- | --- |
| Standing duties | `StandingDuty`, a Zod schema in `src/ambient/duty.ts`, and the `duties` table in `migrations/0009_ambient.sql` | `tests/kit38.test.ts` |
| Event intake | `receive()` in `src/ambient/intake.ts`: the event key is recorded before anything else, and the company comes from where the event arrived | `tests/kit38.test.ts` |
| The model port | `src/models/index.ts`: the catalog, qualification, `route()` (policy first) and `propose()`, the only way a duty reaches a model | `tests/kit39.test.ts`, `kit39-switch.test.ts`, `kit39-prohibit.test.ts` |

None of them imports a runtime's package. The model port names model providers, which is data, not a dependency on a runtime: it is why Chapter 39 could change the model without touching the conversation object, and why Task 3 moves only the conversation object.

**Company or vendor.** Everything above belongs to the company except the runtime's packages. A good `docs/bricks.md` lists each item with your answer, and names the one part that should know which vendor runs the worker: the runtime adapter.

**Never a deduction.** Also listing `@openai/agents` in `package.json` (installed in Lab 35, imported nowhere), or `src/model.ts`'s vendor prices (data about vendors, not a dependency on one).
