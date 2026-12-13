// npm run month-end:workflow -- [--out traces/<name>.jsonl] [--connector http://127.0.0.1:8762/mcp] [--yes]
// Runs sessions/month-end.md live on the workflow in src/workflows/month-end.ts, once, writes its trace as
// spans, and runs the review check on it (Lab 27, Tasks 1 and 2).
// It needs the month-end practice connector (npm run connector:month-end) and your staging key in
// .secrets/anthropic.env. For the unusual vendor's invoice, start npm run connector:unusual and pass its
// address with --connector. It prints the budget and stops unless you pass --yes: ask the person first.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { assertSessionPrices, loadSessionConfig, readSession } from "../src/loop/session.js";
import { allowOnly, connectToConnector } from "../src/loop/tools.js";
import { RunRecorder } from "../src/trace/run-trace.ts";
import * as workflow from "../src/workflows/month-end.ts";

function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) throw new Error(`Missing ${path}.`);
  const env: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
process.on("uncaughtException", (error) => { console.error(error instanceof Error ? error.message : String(error)); process.exit(1); });
if (!workflow.BUILT) throw new Error("src/workflows/month-end.ts is still the kit's stub. Build it in Task 1 first.");
const config = loadSessionConfig(value("config"));
assertSessionPrices(config);
const session = readSession(config.session);
const out = value("out") ?? "traces/workflow-live.jsonl";
if (/month-end-pass\.jsonl$|traces\/broken\//.test(out)) throw new Error("That file is the lab's evidence. Write your own run to another file.");
console.log(`One live run of the workflow: at most ${config.limits.maxTurns} requests to the model, a budget of $${config.limits.maxCostUsd.toFixed(2)}, model ${config.model}.`);
if (!args.includes("--yes")) { console.log("Nothing was sent. Run it again with --yes once the person has agreed."); process.exit(0); }

// TODO(editor): with whose access the workflow's own code calls the connector is not decided (the lab's
// page, Task 1). Here it is the builder's test token for the practice connector, as npm run month-end uses.
const connection = await connectToConnector(value("connector") ?? process.env.CONNECTOR_URL ?? "http://127.0.0.1:8761/mcp", readEnvFile(".secrets/connector.env").CONNECTOR_TOKEN);
const recorder = new RunRecorder({
  build: "workflow", session: config.session, recorded: true, scripted: false, note: "Written by scripts/month-end-workflow.ts from a live run.",
  date: config.date, company: config.memory?.company ?? "org_brightline", request: session.request, model: config.model, prices: config.prices,
  limits: config.limits, settings: { connector: value("connector") ?? "month-end" },
});
try {
  const client = new Anthropic({ apiKey: readEnvFile(".secrets/anthropic.env").ANTHROPIC_API_KEY, timeout: 120_000, maxRetries: 2 });
  const deps = { client, runTool: allowOnly(connection.runTool), recorder, model: config.model, limits: config.limits, prices: config.prices, today: config.today, request: session.request, ...workflow.runSettings() };
  const r = await workflow.runWorkflow(deps as workflow.WorkflowDeps);
  console.log(`--- stop: ${r.stop} | requests: ${r.requests} | cost: $${r.costUsd.toFixed(4)} --- trace: ${out}`);
  console.log(r.failures.length ? `The review FAILS the check:\n${r.failures.map((f) => `  ${f}`).join("\n")}` : "The review passes the check.");
} finally {
  writeFileSync(out, recorder.text()); // the spans made so far are kept, even when the run stopped early
  await connection.close();
}
