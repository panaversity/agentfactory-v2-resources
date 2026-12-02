// Records the single fixtures of Lab 25 that scripts/eval-live.ts does not. Run it in the end state:
//
//   cd tools/brightline-lab-ch25/end-state/brightline-ap
//   npx tsx ../../record/record-fixtures.mts morning       INV-8340 on the first prompt, up to 5 tries
//   npx tsx ../../record/record-fixtures.mts max-tokens    a cut answer whose text still parses, up to 3 tries
//   npx tsx ../../record/record-fixtures.mts wrong-total   no request: from the recorded red reply of x14
//
// It writes a file only when the response is what the story needs, exactly as it came back, with
// "recorded": true. It never edits a response. When no try comes out right it writes nothing, and says so:
// scripting the fixture is then a person's decision (decision E10).
// The key is read from .secrets/anthropic.env and never printed. Never run it without the editor's yes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const here = (path: string) => pathToFileURL(resolve(path)).href;
const { extractionRequest, firstExtractionRequest, EXTRACT_PROMPT_FILE, EXTRACT_SCHEMA_FILE } = await import(here("src/extract/extract-invoice.ts"));
const { getInvoiceResult } = await import(here("src/extract/get-invoice.ts"));
const { lastJsonValue, schemaProblems } = await import(here("src/extract/json-schema.ts"));

const what = process.argv[2];
const today = new Date().toISOString().slice(0, 10);
const save = (path: string, value: unknown) => { writeFileSync(path, JSON.stringify(value, null, 2) + "\n"); console.log(`written: ${path}`); };
const schema = JSON.parse(readFileSync(EXTRACT_SCHEMA_FILE, "utf8"));
const model = JSON.parse(readFileSync("src/sdk/config.json", "utf8")).models.claude as string;
const invoice = { ref: "INV-8340", text: readFileSync("data/invoices/new/INV-8340.txt", "utf8") };

if (what === "wrong-total") {
  const source = "tests/fixtures/eval/extractions/x14.json";
  if (!existsSync(source)) { console.error(`stopped: ${source} is not recorded yet. Lab 24's replay set comes first.`); process.exit(1); }
  const red = JSON.parse(readFileSync(source, "utf8")) as { reply: string; invoice: string };
  const fields = JSON.parse(red.reply) as { amountCents: number; subtotalCents: number };
  if (fields.amountCents !== fields.subtotalCents || schemaProblems(schema, fields, "shape").length) { console.error("stopped: the recorded reply of x14 is not a valid answer with its total equal to its subtotal. Do not edit it."); process.exit(1); }
  save("tests/fixtures/output/wrong-total.json", { recorded: true, scripted: false, invoice: red.invoice,
    note: `The fields are the recorded reply of ${source}, unchanged. The response around them was built by tools/brightline-lab-ch25/record/record-fixtures.mts on ${today}: the reply was recorded before the schema, as one text.`,
    response: { type: "message", role: "assistant", model, content: [{ type: "text", text: red.reply }], stop_reason: "end_turn" } });
  process.exit(0);
}
if (what !== "morning" && what !== "max-tokens") { console.error("say which: morning, max-tokens or wrong-total"); process.exit(1); }

for (const line of existsSync(".secrets/anthropic.env") ? readFileSync(".secrets/anthropic.env", "utf8").split("\n") : []) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
if (!process.env.ANTHROPIC_API_KEY) { console.error("stopped: no key. Nothing is recorded without one, and nothing is written by hand."); process.exit(1); }
const Anthropic = createRequire(resolve("package.json"))("@anthropic-ai/sdk").default;
const client = new Anthropic();
const prices = JSON.parse(readFileSync("src/loop/config.json", "utf8")).prices;

if (what === "morning") {
  const prompt = "prompts/extract-invoice.v1.md";
  const request = firstExtractionRequest(invoice.text, readFileSync(prompt, "utf8"), model);
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const response = await client.messages.create(request);
    const reply = response.content.filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
    const terms = (lastJsonValue(reply) as { terms?: unknown } | undefined)?.terms;
    console.log(`try ${attempt}: terms ${JSON.stringify(terms)}`);
    if (terms === "Net 30 days") {
      save("tests/fixtures/extract/inv-8340-morning.json", { recorded: true, scripted: false, invoice: invoice.ref, prompt, model, recorded_on: today, tries: attempt, prices, request, reply, stop_reason: response.stop_reason, usage: response.usage,
        note: "Recorded. The reply is exactly as it came back." });
      process.exit(0);
    }
  }
  console.error('stopped: five tries, and none read the terms as "Net 30 days". Nothing was written. Tell the editor (decision E10).');
  process.exit(1);
}

// max-tokens: the whole exchange, with the answer's token limit set just above the answer's own length, lower
// on each try. A response is kept only if the API itself stopped it at the limit and its text still parses.
const first = extractionRequest(invoice.ref, readFileSync(EXTRACT_PROMPT_FILE, "utf8"), model, schema);
const asked = await client.messages.create(first);
const calls = asked.content.filter((b: { type: string }) => b.type === "tool_use");
if (asked.stop_reason !== "tool_use" || !calls.length) { console.error(`stopped: the model did not ask for get_invoice (stop reason ${asked.stop_reason}).`); process.exit(1); }
const messages = [...first.messages, { role: "assistant", content: asked.content }, { role: "user", content: calls.map((c: never) => getInvoiceResult(c, invoice)) }];
const whole = await client.messages.create({ ...first, messages });
const length = whole.usage.output_tokens as number;
for (let attempt = 1; attempt <= 3; attempt += 1) {
  const request = { ...first, messages, max_tokens: length - attempt + 1 };
  const response = await client.messages.create(request);
  const text = response.content.filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  const parses = lastJsonValue(text) !== undefined && schemaProblems(schema, lastJsonValue(text), "shape").length === 0;
  console.log(`try ${attempt}: max_tokens ${request.max_tokens}, stop reason ${response.stop_reason}, parses as a whole answer: ${parses}`);
  if (response.stop_reason === "max_tokens" && parses) {
    save("tests/fixtures/output/max-tokens.json", { recorded: true, scripted: false, invoice: invoice.ref, model, recorded_on: today, tries: attempt, prices, request,
      note: "Recorded. The response is exactly as it came back: cut at the token limit, with text that still parses.", response });
    process.exit(0);
  }
}
console.error("stopped: three tries, and none was cut at the limit with text that still parses. Nothing was written. Tell the editor (decision E10).");
process.exit(1);
