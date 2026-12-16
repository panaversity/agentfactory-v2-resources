// Lab 38, Task 2: once per event, once per action (38.3).
import { z } from "zod";
import { db } from "../db";

export type SourceEvent = { id: string; at: string; source: string; to?: string; kind: string; [k: string]: unknown };

/** The company comes from where the event arrived (a mail address, a bank account, a schedule), never from its text. */
export async function route(env: Env, evt: SourceEvent) {
  const [r] = await db(env).query(`select org_id, duty_id from addresses where address = $1`, [evt.to ?? ""]);
  return r ? { orgId: r.org_id as string, dutyId: r.duty_id as string } : null;
}

/** How long a delivery may hold an event before another delivery may take it over. */
export const LEASE_MINUTES = 5;

/** Record the event's key before anything else, as "processing". A key that is "done" means no model call, no task, no alert.
 *  A key still "processing" after the lease means the worker died before finishing: this delivery resumes it, which is safe
 *  because every effect (task, draft, notification) has its own key. `complete` marks the key done once the effects are saved. */
/** The lease runs on the worker's own clock (`now`, injectable for tests), never on the event's time: a redelivery can
 *  keep the time the business event happened, so a lease measured from `evt.at` would never expire. */
export async function receive(env: Env, evt: SourceEvent, opts: { now?: number } = {}) {
  const where = await route(env, evt);
  if (!where) return { status: "refused" as const, reason: `no company receives events at ${evt.to}` };
  const key = `${where.orgId}:${where.dutyId}:${evt.id}`;
  const nowMs = opts.now ?? Date.now();
  const now = new Date(nowMs).toISOString(); // one clock format, so times compare as text
  const fresh = await db(env).query(`insert into event_keys (key, org_id, event_id, status, claimed_at) values ($1, $2, $3, 'processing', $4)
    on conflict (key) do nothing returning key`, [key, where.orgId, evt.id, now]);
  if (fresh.length) return { status: "new" as const, key, ...where };
  const stale = new Date(nowMs - LEASE_MINUTES * 60000).toISOString();
  const taken = await db(env).query(`update event_keys set claimed_at = $2 where key = $1 and status = 'processing' and claimed_at < $3 returning key`,
    [key, now, stale]);
  return { status: taken.length ? ("resume" as const) : ("duplicate" as const), key, ...where };
}

export async function complete(env: Env, key: string) {
  await db(env).query(`update event_keys set status = 'done' where key = $1`, [key]);
}

const InboxItem = z.object({ title: z.string().min(1), taskId: z.string().min(1), body: z.string().optional() });
const Draft = z.object({ to: z.string().min(1), body: z.string().min(1) });

/** A draft and its inbox item are saved together, in one transaction, or not at all. */
export async function saveAction(env: Env, a: { orgId: string; key: string; draft: unknown; inbox: unknown }) {
  const item = InboxItem.parse(a.inbox), draft = Draft.parse(a.draft);
  if (await loadAction(env, a.orgId, a.key)) return "exists";
  try {
    await db(env).transaction([
      { sql: `insert into actions (key, org_id, draft) values ($1, $2, $3)`, params: [a.key, a.orgId, draft] },
      { sql: `insert into inbox (org_id, task_id, title, body, action_key) values ($1, $2, $3, $4, $5)`, params: [a.orgId, item.taskId, item.title, item.body ?? null, a.key] },
    ]);
  } catch (e) {
    if (await loadAction(env, a.orgId, a.key)) return "exists"; // another delivery saved it first
    throw e;
  }
  return "saved";
}

export async function loadAction(env: Env, orgId: string, key: string) {
  const [r] = await db(env).query(`select draft from actions where org_id = $1 and key = $2`, [orgId, key]);
  if (!r) return null;
  const [i] = await db(env).query(`select title, task_id from inbox where org_id = $1 and action_key = $2`, [orgId, key]);
  return { draft: typeof r.draft === "string" ? JSON.parse(r.draft) : r.draft, inbox: i ?? null };
}

/** An inbox item with no draft behind it: a brief, a stop, a question. */
export async function note(env: Env, orgId: string, item: { taskId: string; title: string; body?: string }) {
  const i = InboxItem.parse(item);
  await db(env).query(`insert into inbox (org_id, task_id, title, body) values ($1, $2, $3, $4)`, [orgId, i.taskId, i.title, i.body ?? null]);
}

export async function inbox(env: Env, orgId: string) {
  return (await db(env).query(`select task_id, title, body, action_key from inbox where org_id = $1 order by id`, [orgId]))
    .map((r: any) => ({ taskId: r.task_id, title: r.title, body: r.body, actionKey: r.action_key }));
}
