// The lab ships this test. Step 8 on the local runtime: the 50 invoices, priced from model.ts.
// npm run batch prints the numbers for docs/cost-report.md. Against npm run dev or a deployed worker: npm run batch:live.
// The counts assume the lab's invoices: 3 PO mismatches and 1 duplicate. If your spec changed the approval
// limit, the number of approvals changes, but every answered approval except the last is approved.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import ids from "../fixtures/batch-50/invoices.json";
import { cost, models, qwenTiers } from "../src/model";
import { answer, conversation, finish, ledger, sleep } from "./helpers";

it("prices the 50 invoices", async () => {
  const run = `batch-${env.MODEL}`;
  // Each invoice in its own conversation, one after another, as the accounting system sends them.
  for (const [n, id] of ids.entries()) await conversation(`${run}-${n}`).submit(`Pay invoice ${id}`, `${run}-${n}`);
  await sleep(500);
  // Approve every approval but the last; reject the last (5 and 1 with the lab's $500 limit).
  const waiting: any[] = [];
  for (const [n] of ids.entries()) {
    const s = await conversation(`${run}-${n}`).status();
    waiting.push(...s.approvals.filter((x: any) => x.status === "waiting"));
  }
  const answered = waiting.length;
  for (const [i, a] of waiting.entries()) await answer(a.link, i < answered - 1, i < answered - 1 ? "" : "PO is on hold");
  const outcomes: Record<string, number> = {};
  let calls = 0, input = 0, output = 0;
  for (const [n] of ids.entries()) {
    const done = await finish(`${run}-${n}`, `${run}-${n}`);
    const kind = /already posted|duplicate/.test(done.text) ? "duplicate" : /does not match/.test(done.text) ? "mismatch"
      : /rejected/.test(done.text) ? "rejected" : /posted/.test(done.text) ? "posted" : "other";
    outcomes[kind] = (outcomes[kind] ?? 0) + 1;
    for (const u of await conversation(`${run}-${n}`).usage()) { calls += u.calls; input += u.input; output += u.output; }
  }
  const price = env.MODEL === "economy" ? qwenTiers.short : models.haiku.peak;
  const inUsd = cost({ inputM: input / 1e6, outputM: 0 }, price);
  const outUsd = cost({ inputM: 0, outputM: output / 1e6 }, price);
  console.log(JSON.stringify({ model: env.MODEL, approvalsAnswered: answered, outcomes, calls, input, output,
    inputUsd: +inUsd.toFixed(4), outputUsd: +outUsd.toFixed(4), perInvoiceUsd: +((inUsd + outUsd) / ids.length).toFixed(5) }, null, 1));
  expect(answered).toBeGreaterThan(1);
  expect(outcomes.posted).toBe(45);   // 50 - 3 mismatches - 1 duplicate - 1 rejected
  expect(outcomes.rejected).toBe(1);
  expect(outcomes.mismatch).toBe(3);
  expect(outcomes.duplicate).toBe(1);
}, 120_000);
