// npm run schema:probe      (Lab 25, Task 3, step 3)
//
// One live request, with the full schema as it is, ranges included, in output_config.format. It shows what
// the API does with a schema that holds `minimum`: the status code and the error's text. It is one request,
// it reads no invoice, and it prints no key. Run it only when the person has said yes.
import { readFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { EXTRACT_SCHEMA_FILE } from "../src/extract/extract-invoice.ts";

for (const line of (() => { try { return readFileSync(".secrets/anthropic.env", "utf8").split("\n"); } catch { return []; } })()) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
if (!process.env.ANTHROPIC_API_KEY) { console.error("stopped: no key. Paste your staging key into .secrets/anthropic.env yourself."); process.exit(1); }

const model = (JSON.parse(readFileSync("src/sdk/config.json", "utf8")) as { models: { claude: string } }).models.claude;
const schema = JSON.parse(readFileSync(EXTRACT_SCHEMA_FILE, "utf8")) as Record<string, unknown>;
const request = { model, max_tokens: 64, messages: [{ role: "user", content: "Answer with any invoice." }], output_config: { format: { type: "json_schema", schema } } };
console.log("Sending 1 request, with the full schema, ranges included.");
try {
  const response = await new Anthropic().messages.create(request as never);
  console.log(`status 200, stop reason ${(response as { stop_reason: string | null }).stop_reason}. The API accepted the schema: record this in ports/ch25.md, because the chapter says it refuses it.`);
} catch (error) {
  const e = error as { status?: number; message?: string };
  console.log(`status ${e.status ?? "unknown"}`);
  console.log(e.message ?? String(error));
}
