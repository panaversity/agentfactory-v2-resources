// Lab 34: the role contract's rules that code checks. Change them here, and in spec-reconcile.md.
export const CONTRACT = {
  workerId: "brightline-ap",
  // Who may approve a month-end report, per client company.
  reportReviewers: { acme: ["ana.morales"], "lahore-foods": ["ana.morales"] } as Record<string, string[]>,
  escalateTo: "ana.morales.manager",       // when no review arrives in time
  reviewWaitDays: 7,                       // 7 calendar days covers 5 working days
  modelBudgetUsd: 0.5,                     // for the model step of one reconciliation
  monthlyModelBudgetUsd: 20,               // for the whole worker (the coordinator)
  lockTtlMs: 60_000,                       // a lock expires if its holder dies
};

// The client companies, with the time zone their month-end runs in.
export const CLIENTS = [
  { id: "acme", timeZone: "America/Chicago" },
  { id: "lahore-foods", timeZone: "Asia/Karachi" },
];

// ---- Lab 35 answer key, Step 4: the role contract in code. One check, before every tool and process.
import { db } from "./db";

export type RoleContract = {
  role: string; serves: string[]; tools: string[]; processes: string[];
  limits: { payment_per_invoice_usd: number; payments_per_day_usd: number; model_spend_per_month_usd: number };
  approval_required: { action: string; over_usd: number; approver_role: string }[];
  data_class: string;
};
/** Built by trusted code from the assignment record when a conversation starts. Never from tool arguments. */
export type TrustedContext = { tenantId: string; workerId: string; workerVersion: number; assignmentId?: string; correlationId?: string; release?: string };
export type Action = { kind: "tool" | "process" | "step"; name: string; tenantId?: string; amountUsd?: number; approved?: boolean };
export type Decision = { result: "allow" | "deny" | "needs_approval"; reason: string };

/** The default context for Brightline's own conversations (Labs 33 and 34), which have no assignment. */
export const BRIGHTLINE: TrustedContext = { tenantId: "brightline", workerId: "brightline-ap", workerVersion: 1 };

export async function contractFor(env: Env, workerId: string, version: number): Promise<RoleContract> {
  const [row] = await db(env).query(`select c.body from worker_versions v join contracts c on c.id = v.contract_id
    where v.worker_id = $1 and v.version = $2`, [workerId, version]);
  if (!row) throw new Error(`no contract for ${workerId} v${version}`);
  return typeof row.body === "string" ? JSON.parse(row.body) : row.body;
}

/** Today's payments by this worker, from the decisions it recorded when it paid. */
async function paidToday(env: Env, ctx: TrustedContext): Promise<number> {
  const rows = await db(env).query(`select reason from decisions where worker_id = $1 and action = 'paid'
    and at >= current_date`, [ctx.workerId]);
  return rows.reduce((s: number, r: any) => s + Number(r.reason), 0);
}

export async function authorize(env: Env, action: Action, ctx: TrustedContext): Promise<Decision> {
  const c = await contractFor(env, ctx.workerId, ctx.workerVersion);
  const d = await decide(env, c, action, ctx);
  if (d.result !== "allow") await record(env, ctx, `${action.kind}:${action.name}`, d.result, d.reason);
  return d;
}

async function decide(env: Env, c: RoleContract, a: Action, ctx: TrustedContext): Promise<Decision> {
  const deny = (reason: string): Decision => ({ result: "deny", reason });
  if (a.tenantId && !c.serves.includes(a.tenantId)) return deny(`wrong tenant: this worker serves ${c.serves.join(", ")}, not ${a.tenantId}`);
  if (a.kind === "tool" && !c.tools.includes(a.name)) return deny(`${a.name} is not in this worker's contract`);
  if (a.kind === "process" && !c.processes.includes(a.name)) return deny(`process ${a.name} is not in this worker's contract`);
  if ((a.name === "post_invoice" || a.name === "request_approval") && a.amountUsd !== undefined &&
      a.amountUsd > c.limits.payment_per_invoice_usd)   // refuse before asking Ana, not after
    return deny(`over the $${c.limits.payment_per_invoice_usd} limit per invoice for this worker; a person must post it`);
  if (a.name === "post_invoice" && a.amountUsd !== undefined) {
    if ((await paidToday(env, ctx)) + a.amountUsd > c.limits.payments_per_day_usd) return deny(`over the $${c.limits.payments_per_day_usd} daily limit`);
    const rule = c.approval_required.find((r) => r.action === "post_invoice" && a.amountUsd! > r.over_usd);
    if (rule && !a.approved) return { result: "needs_approval", reason: `needs approval by ${rule.approver_role} first (over $${rule.over_usd})` };
  }
  return { result: "allow", reason: "" };
}

/** Every deny and every needs_approval is recorded, with the trusted IDs. */
export async function record(env: Env, ctx: Partial<TrustedContext>, action: string, result: string, reason: string) {
  await db(env).query(`insert into decisions (id, tenant_id, worker_id, assignment_id, correlation_id, action, result, reason)
    values ($1, $2, $3, $4, $5, $6, $7, $8)`, [crypto.randomUUID(), ctx.tenantId ?? null, ctx.workerId ?? null,
    ctx.assignmentId ?? null, ctx.correlationId ?? null, action, result, reason]);
}
