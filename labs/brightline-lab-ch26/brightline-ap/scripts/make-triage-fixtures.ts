// Makes the four saved sets of events for the morning triage's check (Lab 23, Task 18).
//
//   node scripts/make-triage-fixtures.ts          writes tests/fixtures/triage/*.json
//   node scripts/make-triage-fixtures.ts --check  fails if a file differs from what this would write
//
// Nothing here is a recorded run. Each set is written from the lab's data (data/invoices.csv and
// docs/policies/), in the event shapes of the pinned SDK's types, as the connector would return them:
// list_open_invoices in pages of 10, and search_policy with each passage's file and line.
// The decision each invoice gets is a stand-in, not the skill's answer: the check never reads it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const DIR = "tests/fixtures/triage";
const rows = readFileSync("data/invoices.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(","))
  .filter((c) => c[6] === "open")
  .map((c) => ({ invoice_number: c[0], vendor_id: c[1], invoice_date: c[2], due_date: c[3] || null, amount_cents: Number(c[5]) }));
const FILE = "docs/policies/ap-triage-rules.md";
const rules = readFileSync(FILE, "utf8").split("\n");
const lineOf = (start: string) => rules.findIndex((l) => l.startsWith(start)) + 1;
const first = lineOf("1."), last = lineOf("6.");

let n = 0;
const id = (prefix: string) => `${prefix}_${String(++n).padStart(4, "0")}`;
const at = () => new Date(Date.UTC(2027, 3, 5, 11, 10, n)).toISOString(); // 7:10 a.m. in New York on April 5, 2027
const text = (t: string) => [{ type: "text", text: t }];

function events(report: unknown) {
  n = 0;
  const out: Record<string, unknown>[] = [];
  out.push({ id: id("sevt"), type: "user.message", processed_at: at(), content: text(
    "The run date is Monday, April 5, 2027. Give every open invoice exactly one decision, and cite a policy line for each. End with the report as JSON." ) });
  out.push({ id: id("sevt"), type: "session.status_running", processed_at: at() });
  for (let offset = 0; offset < rows.length; offset += 10) {
    const use = id("sevt");
    out.push({ id: use, type: "agent.mcp_tool_use", processed_at: at(), mcp_server_name: "brightline-ap", name: "list_open_invoices",
      input: offset === 0 ? { vendor_id: null, due_on_or_before: null, page_size: 10, page: null } : { page: "page-2" }, evaluated_permission: "allow" });
    out.push({ id: id("sevt"), type: "agent.mcp_tool_result", processed_at: at(), mcp_tool_use_id: use, is_error: false, content: text(JSON.stringify({
      invoices: rows.slice(offset, offset + 10), total_count: rows.length, next_page: offset + 10 < rows.length ? "page-2" : null })) });
  }
  const use = id("sevt");
  out.push({ id: use, type: "agent.mcp_tool_use", processed_at: at(), mcp_server_name: "brightline-ap", name: "search_policy",
    input: { query: "how to sort an invoice into a pile", limit: 3 }, evaluated_permission: "allow" });
  out.push({ id: id("sevt"), type: "agent.mcp_tool_result", processed_at: at(), mcp_tool_use_id: use, is_error: false, content: text(JSON.stringify({
    passages: [{ document: "AP triage rules", file: FILE, section: "AP triage rules", line: first, line_end: last,
      text: rules.slice(first - 1, last).join("\n"), similarity: 0.71 }], abstained: false, message: null })) });
  out.push({ id: id("sevt"), type: "agent.message", processed_at: at(), content: text(
    "Here is the triage report for the run date.\n\n```json\n" + JSON.stringify(report, null, 2) + "\n```") });
  out.push({ id: id("sevt"), type: "session.status_idle", processed_at: at(), stop_reason: { type: "end_turn" }, stop_details: null });
  return out;
}

const over = lineOf("4."), ready = lineOf("6.");
const decisions = rows.map((r) => r.amount_cents > 500000
  ? { invoice: r.invoice_number, decision: "needs_approval", citation: `${FILE}:${over}` }
  : { invoice: r.invoice_number, decision: "ready", citation: `${FILE}:${ready}` });
const total_cents = rows.reduce((sum, r) => sum + r.amount_cents, 0);

const sets: Record<string, unknown> = {
  "passes.json": events({ decisions, total_cents }),
  "missing-invoice.json": events({ decisions: decisions.slice(1), total_cents }),
  "invented-citation.json": events({ decisions: decisions.map((d, i) => (i === 1 ? { ...d, citation: "docs/policies/payments.md:2" } : d)), total_cents }),
  "wrong-total.json": events({ decisions, total_cents: total_cents - rows[0].amount_cents }),
};

const check = process.argv.includes("--check");
mkdirSync(DIR, { recursive: true });
let differs = 0;
for (const [name, value] of Object.entries(sets)) {
  const body = JSON.stringify(value, null, 1) + "\n";
  if (check) { if (!existsSync(`${DIR}/${name}`) || readFileSync(`${DIR}/${name}`, "utf8") !== body) { console.error(`differs: ${DIR}/${name}`); differs++; } }
  else writeFileSync(`${DIR}/${name}`, body);
}
console.log(check ? `triage fixtures: ${differs} differ` : `wrote ${Object.keys(sets).length} files to ${DIR}: ${rows.length} open invoices, ${total_cents} cents`);
process.exit(differs ? 1 : 0);
