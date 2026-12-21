// npm run month-end -- [--out traces/<name>.jsonl] [--config sessions/<other>.config.json]
// Runs sessions/month-end.md live on your own loop, once, and writes its trace (Lab 26).
// It needs the month-end practice connector (npm run connector:month-end) and your staging key in
// .secrets/anthropic.env. It prints the budget and stops unless you pass --yes: ask the person first.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { allowOnly, connectToConnector } from "../src/loop/tools.js";
import { assertSessionPrices, firstMessage, loadSessionConfig, readSession, runSession, traceText } from "../src/loop/session.js";
import { sessionInstructions } from "../src/loop/session-instructions.js";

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
const config = loadSessionConfig(value("config"));
assertSessionPrices(config);
const session = readSession(config.session);
const out = value("out") ?? "traces/month-end-live.jsonl";
if (out.endsWith("month-end-drift.jsonl")) throw new Error("traces/month-end-drift.jsonl is Friday's run. Write your own run to another file.");
console.log(`One live session: up to ${config.limits.maxTurns} requests, a budget of $${config.limits.maxCostUsd.toFixed(2)}, model ${config.model}, summary at ${config.summary.trigger_tokens} input tokens.`);
if (!args.includes("--yes")) { console.log("Nothing was sent. Run it again with --yes once the person has agreed."); process.exit(0); }

const connector = readEnvFile(".secrets/connector.env");
const connection = await connectToConnector(process.env.CONNECTOR_URL ?? "http://127.0.0.1:8761/mcp", connector.CONNECTOR_TOKEN);
try {
  const client = new Anthropic({ apiKey: readEnvFile(".secrets/anthropic.env").ANTHROPIC_API_KEY, timeout: 120_000, maxRetries: 2 });
  const summaryInstructions = config.summary.instructions_file ? readFileSync(config.summary.instructions_file, "utf8") : undefined;
  const r = await runSession({ client, config, instructions: sessionInstructions(config.instructions), request: session.request, firstMessage: firstMessage(config.today, session), runTool: allowOnly(connection.runTool), summaryInstructions });
  writeFileSync(out, traceText(r.lines));
  console.log(`--- stop: ${r.stop} | turns: ${r.turns} | cost: $${r.costUsd.toFixed(4)} --- trace: ${out}`);
} finally {
  await connection.close();
}
