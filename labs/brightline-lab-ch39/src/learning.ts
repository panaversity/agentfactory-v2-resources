// Lab 36 answer key, Step 7: the learning budget and the stop rules, shared by dreaming and evaluation.
import { db } from "./db";
import { contractFor, type TrustedContext } from "./contract";
import { coordinator } from "./coordinator";
import { callCost, type ModelRow } from "./router";

export type LearningRules = {
  approver_role: string; approval_valid_hours: number; canary_share: number; max_correction_rise: number;
  max_cost_rise: number; min_new_records: number; stop_after_rejections: number; autonomy_ceiling: number;
};

/** The worker's trusted context and its learning rules, from the platform's records. */
export async function learningContext(env: Env, workerId: string) {
  const [w] = await db(env).query(`select tenant_id, current_version from platform_workers where id = $1`, [workerId]);
  if (!w) throw new Error(`no worker ${workerId}`);
  const ctx: TrustedContext = { tenantId: w.tenant_id, workerId, workerVersion: Number(w.current_version) };
  const c: any = await contractFor(env, workerId, ctx.workerVersion);
  if (!c.learning || c.limits.learning_budget_per_month_usd === undefined) throw new Error(`${workerId}'s contract has no learning rules`);
  return { ctx, contract: c, rules: c.learning as LearningRules, budgetUsd: Number(c.limits.learning_budget_per_month_usd) };
}

export const thisMonth = () => new Date().toISOString().slice(0, 7);

/** One learning model call: reserve from the learning budget first, then record usage with kind "learning".
 *  A safety or correctness fix may go over the budget; the reservation says so. */
export async function learningCall(env: Env, workerId: string, purpose: string, model: ModelRow,
    usage: { input: number; output: number }, opts: { safety?: boolean; role?: string; activity: string }) {
  const { ctx, budgetUsd } = await learningContext(env, workerId);
  const actual = callCost(model, usage);
  const co = coordinator(env, workerId);
  const r = await co.reserveLearning(thisMonth(), budgetUsd, actual * 1.5, purpose, !!opts.safety);
  if (!r.ok) return { ok: false as const, reason: r.reason };
  await co.settleLearning(r.id, actual);
  await db(env, opts.role).query(`insert into usage (id, tenant_id, worker_id, assignment_id, correlation_id, activity, model,
      input_tokens, output_tokens, cost_usd, kind) values ($1, $2, $3, null, null, $4, $5, $6, $7, $8, 'learning')`,
    [crypto.randomUUID(), ctx.tenantId, workerId, opts.activity, model.id, usage.input, usage.output, actual.toFixed(6)]);
  return { ok: true as const, costUsd: actual };
}

/** The stop rules (36.7). They decide what is worth learning, never what is worth fixing. */
export async function shouldLearn(env: Env, workerId: string): Promise<{ run: boolean; reason: string }> {
  const { ctx, rules, budgetUsd } = await learningContext(env, workerId);
  const b = await coordinator(env, workerId).learningBudget(thisMonth(), budgetUsd);
  if (b.spentUsd >= b.limitUsd) return { run: false, reason: "the learning budget for the month is used up" };
  const last = await db(env).query(`select state from candidates where worker_id = $1 and state in ('validated', 'rejected', 'approved', 'canary', 'active', 'rolled_back')
    order by at desc limit $2`, [workerId, rules.stop_after_rejections]);
  if (last.length >= rules.stop_after_rejections && last.every((c: any) => c.state === "rejected"))
    return { run: false, reason: `the last ${rules.stop_after_rejections} candidates were rejected: a person should look first` };
  const [run] = await db(env).query(`select max(at) as at from dreaming_runs where worker_id = $1`, [workerId]);
  const [n] = await db(env).query(`select count(*) as n from experience_records where worker_id = $1 and source = 'work'
    and ($2::text is null or at > $2)`, [workerId, run?.at ?? null]);
  if (Number(n.n) < rules.min_new_records) return { run: false, reason: `only ${n.n} new experience records; dreaming waits for ${rules.min_new_records}` };
  const [a] = await db(env).query(`select count(*) as attempted, sum(case when outcome = 'accepted' and corrections = '[]' then 1 else 0 end) as clean
    from experience_records where worker_id = $1 and source = 'work'`, [workerId]);
  if (Number(a.attempted) > 0 && Number(a.clean) / Number(a.attempted) >= rules.autonomy_ceiling)
    return { run: false, reason: "the worker is already accepted without correction almost every time" };
  void ctx;
  return { run: true, reason: "" };
}
