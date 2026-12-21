// npm run replay -- <trace.jsonl> [flags]
// Reads a run back from its trace, with no key and no network. It reads both kinds of trace:
//
// A long session on your own loop (Lab 26, src/loop/session-trace.ts):
//   no flag      the request word for word, the turns, the open invoices, the cost, the review's first and last entries
//   --parts N[,N...]   tokens by part at the turns you name (an estimate)
//   --removals   every event where something was removed from what the model sees
//
// A run as spans (Lab 27, src/trace/run-trace.ts): the SDK worker, the workflow, the orchestrator, the port:
//   no flag      the build, the request word for word, the turns, the limits, the open invoices, the cost
//   --spans      one row a call: who started it, inside which subagent, and its input. Not how the run ended
//   --end        how the run ended, and every call that repeats the call before it
//   --span N     span N whole, with its input and its output
//   --first-request <call id>   what the subagent started by that call was given, beside the brief
//
// Exit 2 means there is no recorded run at that path. It never prints a made-up number.
import { costOf, loadTrace, NoRecordedRun, removals, replaySummary, tokensByPart } from "../src/loop/session-trace.js";
import { firstRequestOf, isRunTrace, loadRunTrace, repeats, runSummary, spanTable } from "../src/trace/run-trace.ts";

const args = process.argv.slice(2);
const VALUED = ["--parts", "--span", "--first-request"];
const path = args.find((a, i) => !a.startsWith("--") && !VALUED.includes(args[i - 1]));
const value = (flag: string) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
if (!path) { console.error("Usage: npm run replay -- traces/<run>.jsonl [--spans] [--end] [--span N] [--first-request <call id>]"); process.exit(1); }

function replayRun(file: string): void {
  const trace = loadRunTrace(file);
  const flags = args.filter((a) => a.startsWith("--"));
  if (!flags.length) console.log(runSummary(trace));
  if (args.includes("--spans")) console.log(spanTable(trace, { withEnd: false }));
  if (args.includes("--end")) {
    console.log(trace.end ? `The run ended: ${trace.end.stop}${trace.end.limit_stop ? ", a limit stop" : ", not a limit stop"}, after ${trace.end.turns} turns.` : "The file has no end line: nothing in this record stopped the run.");
    console.log(`Limits on the run line: turns ${trace.run.limits.maxTurns ?? "not set"}, budget ${trace.run.limits.maxCostUsd ?? "not set"}, seconds ${trace.run.limits.maxSeconds ?? "not set"}.`);
    for (const r of repeats(trace)) console.log(`Repeated: ${r.name} ${r.input}, ${r.times} times in a row, from span ${r.first}.`);
    if (trace.end?.answer) console.log(`The answer:\n${trace.end.answer}`);
  }
  const n = value("--span");
  if (n) {
    const span = trace.spans.find((s) => s.n === Number(n));
    if (!span) throw new Error(`The trace has no span ${n}.`);
    console.log(JSON.stringify(span, null, 2));
  }
  const call = value("--first-request");
  if (call) {
    const first = firstRequestOf(trace, call);
    console.log(`The brief the parent wrote (the input of call ${call}):\n${String(first.brief)}\n`);
    console.log(`What the subagent was given before its first model call, ${first.received.length} part(s):`);
    first.received.forEach((part, i) => console.log(`--- part ${i + 1}${part === first.brief ? " (the brief, word for word)" : ""}\n${part}`));
  }
}

try {
  if (isRunTrace(path)) replayRun(path);
  else {
    const trace = loadTrace(path);
    console.log(replaySummary(trace));
    const at = args.indexOf("--parts");
    if (at >= 0) for (const turn of args[at + 1].split(",").map(Number)) {
      const t = tokensByPart(trace, turn);
      console.log(`\nTokens by part at turn ${turn} (total ${t.total}, the split estimated from characters):`);
      for (const [part, n] of Object.entries(t.parts)) console.log(`  ${part.padEnd(16)} ${n}`);
      for (const [tool, n] of Object.entries(t.byTool)) console.log(`    results of ${tool.padEnd(20)} ${n}`);
    }
    if (args.includes("--removals")) {
      console.log("\nRemovals:");
      for (const r of removals(trace)) console.log(`  turn ${r.turn}: ${r.kind}, ${r.before ?? "?"} input tokens before, ${r.after} after. ${r.detail}`);
      const cost = costOf(trace);
      if (cost) console.log(`  The summaries' own cost: $${cost.summariesUsd.toFixed(4)}`);
    }
  }
} catch (error) {
  if (error instanceof NoRecordedRun) {
    console.error(`${error.message} No recorded run: nothing to replay. See traces/README.md.`);
    process.exit(2);
  }
  throw error;
}
