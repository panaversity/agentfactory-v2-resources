// Lab 38, Task 9 (extension): the worker's own computer, for month-end (38.9).
// One named sandbox per company, no internet, no keys inside, stopped at the end; code checks every total before the workbook is offered.
import { start } from "../standins/sandbox";
import { record } from "./identity";
import nov from "../../fixtures/ambient/sandbox/2026-11/bank.json";
import novL from "../../fixtures/ambient/sandbox/2026-11/ledger.json";
import oct from "../../fixtures/ambient/sandbox/2026-10/bank.json";
import octL from "../../fixtures/ambient/sandbox/2026-10/ledger.json";

type Row = { id: string; amount: number };
const INPUTS: Record<string, { bank: Row[]; ledger: Row[] }> = { "2026-11": { bank: nov, ledger: novL }, "2026-10": { bank: oct, ledger: octL } };
const sum = (rows: Row[]) => rows.reduce((t, r) => t + r.amount, 0);

/** Check the workbook against the inputs in code: totals, and every row traced to a bank line and a ledger line. */
function verify(inp: { bank: Row[]; ledger: Row[] }, wb: any): string | null {
  if (wb.totals?.bank !== sum(inp.bank)) return `bank total ${wb.totals?.bank} does not match the bank lines' total ${sum(inp.bank)}`;
  if (wb.totals?.ledger !== sum(inp.ledger)) return `ledger total ${wb.totals?.ledger} does not match the ledger's total ${sum(inp.ledger)}`;
  const bad = (wb.rows ?? []).filter((r: any) => !inp.bank.some((b) => b.id === r.source?.bank) || !inp.ledger.some((l) => l.id === r.source?.ledger));
  if (bad.length) return `${bad.length} row(s) have no source line`;
  return null;
}

export async function runMonthEnd(env: Env, orgId: string, month: string) {
  const inp = INPUTS[month];
  if (!inp) return { offered: false, reason: `no inputs for ${month}` };
  const box = start(env, { name: `org:${orgId}:sandbox`, internet: false, env: {} });
  try {
    await box.writeFile("in/bank.json", JSON.stringify(inp.bank));
    await box.writeFile("in/ledger.json", JSON.stringify(inp.ledger));
    const run = await box.run("reconcile-month", { month });
    if (!run.ok) { await record(env, { orgId, kind: "workbook-failed", detail: { month, error: run.error } }); return { offered: false, reason: run.error }; }
    const wb = JSON.parse((await box.readFile("out/workbook.json")) ?? "null");
    const problem = verify(inp, wb);
    await box.save();
    if (problem) { await record(env, { orgId, kind: "workbook-refused", detail: { month, problem } }); return { offered: false, reason: problem }; }
    await record(env, { orgId, kind: "workbook-offered", detail: { month, totals: wb.totals } });
    return { offered: true, workbook: wb };
  } finally {
    await box.stop();
  }
}
