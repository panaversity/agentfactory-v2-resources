// Lab 36 answer key, Steps 5 and 8: run recorded assignments on a release, for a canary or a before-and-after report.
// The outcome of each recorded assignment under a release is worked out from the recording:
// a correction that a verified memory in the release fixes is not needed; the typed tool replaces
// the extract call where it recognises the layout. A real run would call the worker; the lab replays.
import { coordinator } from "./coordinator";
import { learningContext } from "./learning";
import { recordExperience } from "./memory";
import { releaseFor, releaseOf, type Manifest } from "./evolution";
import { INVOICE_TEXTS, MONTH } from "./learning-fixtures";
import { TYPED_TOOLS, NOT_THIS_LAYOUT } from "./tools/extract-acme-footer-po";

export function applyRelease(r: any, m: Manifest) {
  const refs = m.memories.map((id) => id.split(".")[0]);
  let corrections = r.corrections, minutes = r.reviewMinutes, firstPass = r.firstPassRight, cost = r.costUsd, usedTool = false;
  if (r.fixedBy && refs.includes(r.fixedBy)) {
    corrections = [];
    minutes = r.mandatoryApproval ? 2 : 0;
    if (firstPass === false) firstPass = true;
  }
  for (const [name] of Object.entries(m.tools)) {
    const got = TYPED_TOOLS[name]?.run(INVOICE_TEXTS[r.invoice] ?? "");
    if (got && got !== NOT_THIS_LAYOUT) { cost = cost - r.extractCostUsd; usedTool = true; }
  }
  return { ...r, corrections, reviewMinutes: minutes, firstPassRight: firstPass, costUsd: Number(cost.toFixed(6)), usedTool };
}

/** Run `n` recorded assignments from the month, each on the release it would get today. */
export async function runRecorded(env: Env, workerId: string, opts: { runId: string; n?: number; offset?: number; source: "canary" | "replay"; release?: string }) {
  const { ctx } = await learningContext(env, workerId);
  const co = coordinator(env, workerId);
  const records = MONTH.records.slice(opts.offset ?? 0, (opts.offset ?? 0) + (opts.n ?? MONTH.records.length));
  const byRelease: Record<string, number> = {};
  for (const r of records) {
    const assignmentId = `${r.assignmentId}-${workerId}-${opts.runId}`;
    const release = opts.release ?? await releaseFor(env, workerId, assignmentId);
    const m = await releaseOf(env, release);
    const out = applyRelease(r, m);
    const canary = JSON.parse((await co.flag("canary")) ?? "null");
    // During a canary, both groups are tagged with it, so they are compared on the same window of work.
    const correlationId = opts.source === "canary" && canary ? `canary-${canary.release}` : `corr-${assignmentId.slice(4)}`;
    if (canary && release === canary.release && await co.takeFault("canary-error")) {
      out.critical = true;                       // npm run inject -- canary-error
      out.corrections = [{ field: "supplier", from: r.supplier, to: "another supplier", by: "ana@acme.example", why: "paid to the wrong supplier" }];
    }
    await recordExperience(env, ctx, { ...out, assignmentId, correlationId, month: MONTH.month, release, source: opts.source });
    byRelease[release] = (byRelease[release] ?? 0) + 1;
  }
  return { ran: records.length, byRelease };
}
