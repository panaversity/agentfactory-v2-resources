// npm run replay -- <trace.jsonl> [--parts N[,N...]] [--removals]
// Reads a long session back from its trace, with no key and no network (Lab 26).
//   no flag      the request word for word, the turns, the open invoices, the cost, the review's first and last entries
//   --parts      tokens by part at the turns you name (an estimate: see src/loop/session-trace.ts)
//   --removals   every event where something was removed from what the model sees
// Exit 2 means there is no recorded run at that path. It never prints a made-up number.
import { costOf, loadTrace, NoRecordedRun, removals, replaySummary, tokensByPart } from "../src/loop/session-trace.js";

const args = process.argv.slice(2);
const path = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--parts");
if (!path) { console.error("Usage: npm run replay -- traces/month-end-drift.jsonl [--parts 1,30] [--removals]"); process.exit(1); }
try {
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
} catch (error) {
  if (error instanceof NoRecordedRun) {
    console.error(`${error.message} No recorded run: nothing to replay. See traces/README.md.`);
    process.exit(2);
  }
  throw error;
}
