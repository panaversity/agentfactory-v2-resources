// npm run month-end:orchestrator -- [--out traces/<name>.jsonl] [--connector http://127.0.0.1:8762/mcp] [--yes]
// Runs sessions/month-end.md live on the orchestrator in src/agents/month-end-orchestrator.ts, once, writes
// its trace as spans, and runs the review check on it (Lab 27, Tasks 1 and 2).
// It needs npm run connector:month-end and your staging key. For the unusual vendor's invoice, start
// npm run connector:unusual and pass its address with --connector. Without --yes it prints the limits and
// sends nothing.
import { readFileSync, writeFileSync } from "node:fs";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { checkReview, type SessionEvent } from "../src/hosted/check-triage.ts";
import { firstMessage, loadSessionConfig, readSession } from "../src/loop/session.js";
import { orchestratorOptions } from "../src/agents/month-end-orchestrator.ts";
import { SdkRecorder, toRunEvents, type SdkMessageLike } from "../src/trace/run-trace.ts";

const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
process.on("uncaughtException", (error) => { console.error(error instanceof Error ? error.message : String(error)); process.exit(1); });
const config = loadSessionConfig(value("config"));
if (!config.memory) throw new Error("sessions/month-end.config.json has no memory owner (Lab 26, Task 2).");
const session = readSession(config.session);
const out = value("out") ?? "traces/orchestrator-live.jsonl";
if (/month-end-pass\.jsonl$|traces\/broken\//.test(out)) throw new Error("That file is the lab's evidence. Write your own run to another file.");

for (const f of [".secrets/anthropic.env", ".secrets/connector.env"]) {
  try {
    for (const line of readFileSync(f, "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch { /* the run fails below, and says which is missing */ }
}
const abort = new AbortController();
const connectorUrl = value("connector") ?? process.env.CONNECTOR_URL ?? "http://127.0.0.1:8761/mcp";
const settings = { connectorUrl, connectorToken: process.env.CONNECTOR_TOKEN ?? "", model: config.model,
  maxTurns: config.limits.maxTurns, maxBudgetUsd: config.limits.maxCostUsd, timeLimitSeconds: config.limits.maxSeconds, persistSession: false };
const options = orchestratorOptions(settings, { memory: config.memory }, (l) => console.log(`  ${l}`), abort);
if (!options.agents) throw new Error("src/agents/month-end-orchestrator.ts is still the kit's stub: it defines no subagent. Build it in Task 1 first.");
// The limits are read from the options themselves, so the trace's run line says what the code really set.
console.log(`One live run of the orchestrator: turn limit ${options.maxTurns ?? "NOT SET"}, budget ${options.maxBudgetUsd === undefined ? "NOT SET" : `$${options.maxBudgetUsd.toFixed(2)}`}, model ${config.model}, subagents: ${Object.keys(options.agents).join(", ")}.`);
if (!args.includes("--yes")) { console.log("Nothing was sent. Run it again with --yes once the person has agreed."); process.exit(0); }

const prompt = firstMessage(config.today, session);
const recorder = new SdkRecorder({
  build: "orchestrator", session: config.session, recorded: true, scripted: false, note: "Written by scripts/month-end-orchestrator.ts from a live run.",
  date: config.date, company: config.memory.company, request: session.request, model: config.model, prices: config.prices,
  limits: { maxTurns: options.maxTurns ?? null, maxCostUsd: options.maxBudgetUsd ?? null, maxSeconds: config.limits.maxSeconds },
  settings: { connector: value("connector") ?? "month-end", settingSources: options.settingSources ?? null, disallowedTools: options.disallowedTools ?? [],
    subagents: Object.fromEntries(Object.entries(options.agents).map(([name, a]) => [name, { description: a.description, tools: a.tools ?? null, maxTurns: a.maxTurns ?? null }])),
    env: Object.fromEntries(Object.entries(options.env ?? {}).filter(([k]) => /SUBAGENT|BUILTIN_AGENTS/.test(k))) },
});
recorder.add({ kind: "user", name: "user", id: "user_1", started_by: "code", parent: null, input: prompt, output: null, ok: true });
const timer = setTimeout(() => abort.abort(), config.limits.maxSeconds * 1000);
try {
  for await (const message of query({ prompt, options })) {
    recorder.take(message as unknown as SdkMessageLike);
    if (message.type === "result") console.log(`result: ${message.subtype}, turns ${message.num_turns}, cost $${message.total_cost_usd.toFixed(4)}`);
  }
} finally {
  clearTimeout(timer);
  if (!recorder.end) recorder.finish({ stop: abort.signal.aborted ? "time_limit" : "error", turns: 0, cost_usd: null, answer: "" });
  writeFileSync(out, recorder.text());
  console.log(`trace: ${out}`);
}
const failures = checkReview(toRunEvents(recorder.trace()) as SessionEvent[]);
console.log(failures.length ? `The review FAILS the check:\n${failures.map((f) => `  ${f}`).join("\n")}` : "The review passes the check.");
