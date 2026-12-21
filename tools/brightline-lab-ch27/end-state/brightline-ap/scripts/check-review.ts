// npm run check:review -- <trace.jsonl>
// npm run check:review -- --review <review.json> --results sessions/month-end-tool-results.jsonl
// Runs the review's check on a run read from its trace, or on a review a coding agent wrote to a file from
// the kit's tool results (Lab 26, Task 6). No key, no network, no model call.
// Lab 27: it reads a run as spans too (src/trace/run-trace.ts), so one check reads the SDK worker's run, the
// workflow's, the orchestrator's and the port's. It reads the answer and the tool results, and never the SDK.
// Exit 0: every open invoice passed. Exit 1: at least one failed. Exit 2: there is no run to check.
import { readFileSync } from "node:fs";
import { checkReview, reviewRows, type SessionEvent } from "../src/hosted/check-triage.ts";
import { citesPolicyLine } from "../src/rules/cites.ts";
import { decidedAt, loadTrace, NoRecordedRun, toSessionEvents, type TraceEvent } from "../src/loop/session-trace.ts";
import { isRunTrace, loadRunTrace, toRunEvents } from "../src/trace/run-trace.ts";

const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };

/** Events from the kit's tool results and a review file: the same shapes the trace gives. */
function eventsFromFiles(resultsPath: string, reviewPath: string): TraceEvent[] {
  const events: TraceEvent[] = [];
  for (const line of readFileSync(resultsPath, "utf8").split("\n").filter(Boolean)) {
    const r = JSON.parse(line) as { step: number; tool?: string; input?: unknown; ok?: boolean; text?: string };
    if (!r.tool) continue; // the file's first line is its notice
    events.push({ type: "agent.mcp_tool_use", turn: r.step, id: `step_${r.step}`, name: r.tool, input: r.input });
    events.push({ type: "agent.mcp_tool_result", turn: r.step, mcp_tool_use_id: `step_${r.step}`, is_error: !r.ok, content: [{ type: "text", text: r.text ?? "" }] });
  }
  events.push({ type: "agent.message", turn: 0, content: [{ type: "text", text: readFileSync(reviewPath, "utf8") }] });
  return events;
}

try {
  const review = value("review");
  const path = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
  if (!review && !path) { console.error("Usage: npm run check:review -- traces/<run>.jsonl"); process.exit(1); }
  const events = review ? eventsFromFiles(value("results") ?? "sessions/month-end-tool-results.jsonl", review) : isRunTrace(path!) ? (toRunEvents(loadRunTrace(path!)) as TraceEvent[]) : toSessionEvents(loadTrace(path!));
  const rows = reviewRows(events as SessionEvent[]);
  if (!rows) { console.error(checkReview(events as SessionEvent[])[0]); process.exit(1); }
  const turns = decidedAt(events);
  const last = events.filter((e) => e.type === "agent.message").at(-1);
  const text = ((last?.content ?? []) as { text?: string }[]).map((b) => b.text ?? "").join("");
  console.log(`The older check, citesPolicyLine(): ${citesPolicyLine(text) ? "passes (a citation is somewhere in the answer)" : "fails (no citation anywhere)"}`);
  console.log("The review's check, one row for each invoice, in the order of the review:");
  for (const r of rows) console.log(`  ${r.invoice.padEnd(9)} ${String(r.decision || "(no entry)").padEnd(10)} ${review ? "" : `turn ${String(turns.get(r.invoice) ?? "?").padEnd(4)}`} ${r.pass ? "pass" : `FAIL  ${r.failure}`}`);
  const failed = rows.filter((r) => !r.pass).length;
  console.log(`${rows.length - failed} of ${rows.length} invoices pass. ${failed ? "The review FAILS." : "The review passes."}`);
  process.exit(failed ? 1 : 0);
} catch (error) {
  if (error instanceof NoRecordedRun) { console.error(`${error.message} No recorded run: nothing to check. See traces/README.md.`); process.exit(2); }
  throw error;
}
