// Lab 38, Task 6: the worker's own identity, keys it never shows, and limits checked before it spends (38.6).
import { db } from "../db";
import { note } from "./intake";

export type Principal = { id: string; orgId: string; role: string; email: string; answerableTo: string };

/** Who the worker is for this company: its own id and mail address, and the person it answers to. Never a person's login. */
export async function principal(env: Env, orgId: string): Promise<Principal> {
  const [r] = await db(env).query(`select id, role, email, answerable_to from principals where org_id = $1`, [orgId]);
  if (!r) throw new Error(`no worker identity for ${orgId}`);
  return { id: r.id, orgId, role: r.role, email: r.email, answerableTo: r.answerable_to };
}

/** A key from the vault, by name. Pass the value to the one call that needs it; never log it, store it or give it to the model. */
export function vaultKey(env: Env, orgId: string, what: "MODEL" | "PORTAL") {
  const name = `KEY_${orgId.toUpperCase().replace(/-/g, "_")}_${what}`;
  const v = (env as unknown as Record<string, string | undefined>)[name];
  if (!v) throw new Error(`no ${what.toLowerCase()} key in the vault for ${orgId} (${name})`);
  return v;
}

export type Line = { orgId: string; dutyId?: string; taskId?: string; revision?: number; kind: string; detail?: unknown; approval?: string; cost?: number };

/** One line on the activity record: which worker, for which company, duty, task and revision, under which approval, at what cost. */
export async function record(env: Env, l: Line) {
  const me = await principal(env, l.orgId);
  await db(env).query(`insert into activity (org_id, worker, duty_id, task_id, revision, kind, detail, approval, cost)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [l.orgId, me.id, l.dutyId ?? null, l.taskId ?? null, l.revision ?? null, l.kind, l.detail === undefined ? null : JSON.stringify(l.detail), l.approval ?? null, Math.round((l.cost ?? 0) * 100)]);
}

export async function activity(env: Env, orgId: string) {
  return (await db(env).query(`select * from activity where org_id = $1 order by id`, [orgId])).map((r: any) => ({
    worker: r.worker, orgId: r.org_id, dutyId: r.duty_id, taskId: r.task_id, revision: r.revision, kind: r.kind,
    detail: typeof r.detail === "string" ? JSON.parse(r.detail) : r.detail, approval: r.approval, cost: r.cost / 100, at: r.at,
  }));
}

const cents = (n: number) => Math.round(n * 100);

/** Check the limits BEFORE spending: per task, per duty per day, per company per month. A stop is one inbox item, not a loop of retries. */
export async function charge(env: Env, c: { orgId: string; dutyId: string; taskId: string; cost: number; day?: string }) {
  const day = c.day ?? new Date().toISOString().slice(0, 10);
  const r = db(env);
  const [lim] = await r.query(`select per_task, per_duty_day, per_company_month from limits where org_id = $1`, [c.orgId]);
  if (!lim) return { ok: false, reason: `no spending limits set for ${c.orgId}` };
  const sum = async (where: string, params: unknown[]) =>
    Number((await r.query(`select coalesce(sum(cents), 0) as s from spend where ${where}`, params))[0].s);
  const add = cents(c.cost);
  const checks: [string, number, number][] = [
    ["task", await sum(`org_id = $1 and task_id = $2`, [c.orgId, c.taskId]), lim.per_task],
    ["duty's daily", await sum(`org_id = $1 and duty_id = $2 and day = $3`, [c.orgId, c.dutyId, day]), lim.per_duty_day],
    ["company's monthly", await sum(`org_id = $1 and substr(day, 1, 7) = $2`, [c.orgId, day.slice(0, 7)]), lim.per_company_month],
  ];
  for (const [name, spent, limit] of checks) {
    if (spent + add > limit) {
      const reason = `this would pass the ${name} limit of ${(limit / 100).toFixed(2)} (spent ${(spent / 100).toFixed(2)}, this call ${c.cost.toFixed(2)})`;
      await note(env, c.orgId, { taskId: c.taskId, title: `Stopped: spending limit reached`, body: reason });
      await record(env, { orgId: c.orgId, dutyId: c.dutyId, taskId: c.taskId, kind: "limit-stop", detail: { reason } });
      return { ok: false, reason };
    }
  }
  await r.query(`insert into spend (org_id, duty_id, task_id, day, cents) values ($1, $2, $3, $4, $5)`, [c.orgId, c.dutyId, c.taskId, day, add]);
  return { ok: true };
}
