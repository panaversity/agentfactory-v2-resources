// npm run month-end:sdk -- [--subagent] [--project-settings] [--out traces/<name>.jsonl] [--yes]
// Runs sessions/month-end.md live on the Claude Agent SDK worker, once (Lab 26, Task 5).
//   no flag             this task's baseline: no subagent
//   --subagent          the vendor lookups run in vendor-lookup
//   --project-settings  step 7 only: load the project's settings files for this one run
// It needs npm run connector:month-end and your staging key. Without --yes it prints the budget and sends nothing.
import { readFileSync, writeFileSync } from "node:fs";
import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { firstMessage, loadSessionConfig, readSession } from "../src/loop/session.js";
import { monthEndOptions } from "../src/sdk/month-end.js";
import { SdkRecorder, type SdkMessageLike } from "../src/trace/run-trace.ts";

const args = process.argv.slice(2);
const config = loadSessionConfig();
if (!config.memory) throw new Error("sessions/month-end.config.json has no memory owner (Task 2).");
const session = readSession(config.session);
const subagent = args.includes("--subagent");
console.log(`One live session on the SDK worker${subagent ? ", with vendor-lookup" : ", with no subagent"}: up to ${config.limits.maxTurns} turns, a budget of $${config.limits.maxCostUsd.toFixed(2)}, model ${config.model}.`);
if (!args.includes("--yes")) { console.log("Nothing was sent. Run it again with --yes once the person has agreed."); process.exit(0); }

for (const f of [".secrets/anthropic.env", ".secrets/connector.env"]) {
  try {
    for (const line of readFileSync(f, "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch { /* the run fails below, and says which is missing */ }
}
const abort = new AbortController();
const timer = setTimeout(() => abort.abort(), config.limits.maxSeconds * 1000);
const settings = { connectorUrl: process.env.CONNECTOR_URL ?? "http://127.0.0.1:8761/mcp", connectorToken: process.env.CONNECTOR_TOKEN ?? "", model: config.model,
  maxTurns: config.limits.maxTurns, maxBudgetUsd: config.limits.maxCostUsd, timeLimitSeconds: config.limits.maxSeconds, persistSession: false };
const show = (m: SDKMessage) => {
  // A message made inside the subagent carries the id of the parent's call that started it (26.5).
  const who = "parent_tool_use_id" in m && m.parent_tool_use_id ? "  vendor-lookup" : "parent";
  if (m.type === "assistant") console.log(`${who} assistant: ${m.message.content.map((b) => (b.type === "tool_use" ? `tool_use ${b.name} ${JSON.stringify(b.input)}` : b.type === "text" ? `text "${b.text.slice(0, 90)}"` : b.type)).join(" | ")}`);
  else if (m.type === "result") console.log(`result: ${m.subtype}, turns ${m.num_turns}, cost $${m.total_cost_usd.toFixed(4)}\n${m.subtype === "success" ? m.result : ""}`);
  else if (m.type === "system" && m.subtype === "compact_boundary") console.log("compact_boundary: the harness summarized the conversation here");
};
// Lab 27: with --out, the run is also written as spans (src/trace/run-trace.ts), so it can be replayed and checked.
const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : undefined;
const prompt = firstMessage(config.today, session);
const recorder = new SdkRecorder({
  build: "sdk-worker", session: config.session, recorded: true, scripted: false, note: `Written by scripts/sdk-month-end.ts from a live run${subagent ? ", with vendor-lookup" : ""}.`,
  date: config.date, company: config.memory.company, request: session.request, model: config.model, prices: config.prices,
  limits: { maxTurns: config.limits.maxTurns, maxCostUsd: config.limits.maxCostUsd, maxSeconds: config.limits.maxSeconds }, settings: { subagent, projectSettings: args.includes("--project-settings") },
});
recorder.add({ kind: "user", name: "user", id: "user_1", started_by: "code", parent: null, input: prompt, output: null, ok: true });
try {
  const options = monthEndOptions(settings, { subagent, projectSettings: args.includes("--project-settings"), memory: config.memory }, (l) => console.log(`  ${l}`), abort);
  for await (const message of query({ prompt, options })) { show(message); recorder.take(message as unknown as SdkMessageLike); }
} finally {
  clearTimeout(timer);
  if (out) { writeFileSync(out, recorder.text()); console.log(`trace: ${out}`); }
}
