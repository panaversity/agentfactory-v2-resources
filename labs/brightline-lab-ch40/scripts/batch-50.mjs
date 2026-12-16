// npm run batch:live: the 50 invoices against your worker (npm run dev, or LAB_URL=your deployed URL).
// Approves every approval but the last, rejects the last, then prints the outcomes and the usage.
// Turn the usage into dollars with model.ts, as Step 8 asks.
import { readFileSync } from "node:fs";
import { call, remember } from "./lab.mjs";

const ids = JSON.parse(readFileSync("fixtures/batch-50/invoices.json", "utf8"));
const run = `batch-${Date.now().toString(36)}`;
const conv = (n) => `${run}-${n}`;
for (const [n, id] of ids.entries()) { remember(conv(n)); await call(`/c/${conv(n)}/submit`, { text: `Pay invoice ${id}`, operationId: conv(n) }); }
await new Promise((r) => setTimeout(r, 3000));

// Approve every approval but the last, and reject the last: 5 and 1 with the lab's $500 limit.
const waiting = [];
for (const [n] of ids.entries()) waiting.push(...((await call(`/c/${conv(n)}/status`)).approvals ?? []).filter((x) => x.status === "waiting"));
const answered = waiting.length;
for (const [i, a] of waiting.entries()) {
  const token = new URL(a.link).searchParams.get("token");
  const approved = i < answered - 1;
  await call(`/approve?token=${token}`, { approved, reason: approved ? "" : "PO is on hold" });
}

const outcomes = {}; const usage = {};
for (const [n] of ids.entries()) {
  const done = await call(`/c/${conv(n)}/wait`, { operationId: conv(n) });
  const t = done.text ?? "";
  const kind = /already posted|duplicate/.test(t) ? "duplicate" : /does not match/.test(t) ? "mismatch"
    : /rejected/.test(t) ? "rejected" : /posted/.test(t) ? "posted" : "other";
  outcomes[kind] = (outcomes[kind] ?? 0) + 1;
  for (const u of await call(`/c/${conv(n)}/usage`)) {
    const m = (usage[u.model] ??= { calls: 0, input: 0, output: 0 });
    m.calls += u.calls; m.input += u.input; m.output += u.output;
  }
}
console.log(JSON.stringify({ run, invoices: ids.length, approvalsAnswered: answered, outcomes, usage }, null, 1));
