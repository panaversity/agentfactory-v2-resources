// Lab 36 answer key, Step 8: the autonomy report, from experience records. Every attempt counts.
import { db } from "./db";

export async function autonomyReport(env: Env, workerId: string, f: { month?: string; release?: string; source?: string } = {}) {
  const rows = await db(env).query(`select outcome, corrections, mandatory_approval, review_minutes, first_pass_right, critical, cost_usd
    from experience_records where worker_id = $1 and ($2::text is null or month = $2) and ($3::text is null or release = $3)
    and ($4::text is null or source = $4)`, [workerId, f.month ?? null, f.release ?? null, f.source ?? null]);
  const corr = (r: any) => (typeof r.corrections === "string" ? JSON.parse(r.corrections) : r.corrections).length;
  const attempted = rows.length;                                   // failures and refusals included
  const accepted = rows.filter((r: any) => r.outcome === "accepted").length;
  const clean = rows.filter((r: any) => r.outcome === "accepted" && corr(r) === 0).length;
  const sampled = rows.filter((r: any) => r.first_pass_right !== null);
  const [learning] = await db(env).query(`select coalesce(sum(cast(cost_usd as real)), 0) as usd from usage where worker_id = $1 and kind = 'learning'`, [workerId]);
  const r2 = (x: number) => Number(x.toFixed(4));
  return {
    attempted, accepted, acceptedWithNoCorrection: clean,
    mandatoryApprovals: rows.filter((r: any) => Number(r.mandatory_approval)).length,  // signatures, not corrections
    reviewMinutes: rows.reduce((s: number, r: any) => s + Number(r.review_minutes), 0),
    firstPassAccuracy: sampled.length ? r2(sampled.filter((r: any) => Number(r.first_pass_right)).length / sampled.length) : null,
    criticalErrors: rows.filter((r: any) => Number(r.critical)).length,
    acceptanceRate: attempted ? r2(accepted / attempted) : 0,
    verifiedAutonomyRate: attempted ? r2(clean / attempted) : 0,
    costPerAssignmentUsd: attempted ? Number((rows.reduce((s: number, r: any) => s + Number(r.cost_usd), 0) / attempted).toFixed(6)) : 0,
    learningCostUsd: Number(Number(learning.usd).toFixed(4)),
  };
}
