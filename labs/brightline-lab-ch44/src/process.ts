// Lab 34 answer key, Steps 3 and 4: the process record in Postgres, its event consumer,
// starting a Workflow once, and the hourly check.
import { db } from "./db";
import { CLIENTS, CONTRACT } from "./contract";

export type ReconcileParams = {
  client: string; month: string; processId: string;
  conversation?: string;            // the conversation to tell when it ends
  authorizedBy?: string;
  budgetUsd?: number;               // the model step's budget; the contract's by default
  faults?: { publishFailAfterWrite?: number; matchInterruptOnce?: boolean }; // test hooks only
  workerId?: string; workerVersion?: number; tenantId?: string; correlationId?: string; // Lab 35
};

/** The stable process ID: letters, digits and '-' only. A Workflow rejects ':'. */
export const processIdFor = (client: string, month: string) => `recon-${client}-${month}`;

/** Create the instance, or return the one that exists. Any other error is re-thrown.
 *  `created` means only that create() did not fail: claimStart decides who started it. */
export async function startOnce(binding: Workflow<ReconcileParams>, id: string, params: ReconcileParams) {
  try {
    const inst = await binding.create({ id, params });
    return { created: true, id: inst.id };
  } catch (e: any) {
    if (!/already.?exists/i.test(String(e?.message ?? e))) throw e;
    const inst = await binding.get(id);
    return { created: false, id: inst.id };
  }
}

/** True for one caller only. Two create() calls with one ID, at the same moment, can both return
 *  without an error. One Workflow runs, but both callers would say "started". Postgres accepts one claim. */
export async function claimStart(env: Env, processId: string) {
  const claimed = await db(env).query(
    `insert into process_events (event_id, process_id, kind, body) values ($1, $2, 'claimed', $3)
     on conflict (event_id) do nothing returning event_id`, [`${processId}:claimed`, processId, {}]);
  return claimed.length === 1;
}

/** The consumer: each event is accepted once (primary key); the record changes only then. */
export async function consumeEvent(env: Env, e: { eventId: string; processId: string; kind: string; body: any }) {
  const d = db(env);
  const inserted = await d.query(
    `insert into process_events (event_id, process_id, kind, body) values ($1, $2, $3, $4)
     on conflict (event_id) do nothing returning event_id`, [e.eventId, e.processId, e.kind, e.body]);
  if (!inserted.length) return { accepted: false };
  const b = e.body ?? {};
  if (e.kind === "started") {
    await d.query(
      `insert into processes (process_id, client, month, worker_id, definition, conversation, authorized_by, instance_id, status)
       values ($1, $2, $3, $4, 'reconcile@34.1', $5, $6, $7, 'started') on conflict (process_id) do nothing`,
      [e.processId, b.client, b.month, b.workerId ?? CONTRACT.workerId, b.conversation ?? null, b.authorizedBy ?? null, b.instanceId ?? e.processId]);
  } else {
    const status = ({ review_requested: "waiting_review", published: "published", rejected: "rejected",
      escalated: "escalated", stopped: "stopped" } as Record<string, string>)[e.kind];
    if (status) await d.query(`update processes set status = $1, report_hash = coalesce($2, report_hash),
      cost_usd = coalesce($3, cost_usd), finished_at = case when $1 = 'waiting_review' then null else current_timestamp end
      where process_id = $4`, [status, b.reportHash ?? null, b.costUsd ?? null, e.processId]);
  }
  return { accepted: true };
}

export async function processRecord(env: Env, processId: string) {
  const [p] = await db(env).query(`select * from processes where process_id = $1`, [processId]);
  return p ?? null;
}

/** The hourly check: list disagreements between the records and the Workflows. Fixes nothing. */
export async function hourlyCheck(env: Env, months: string[]) {
  const problems: string[] = [];
  const d = db(env);
  for (const c of CLIENTS) for (const month of months) {
    const id = processIdFor(c.id, month);
    const [rec] = await d.query(`select status from processes where process_id = $1`, [id]);
    let wf: string | null = null;
    try { wf = (await (await env.RECONCILE.get(id)).status()).status; } catch { wf = null; }
    if (wf && !rec) problems.push(`${id}: a Workflow (${wf}) with no process record`);
    if (rec && !wf && rec.status !== "published") problems.push(`${id}: recorded as ${rec.status}, but no Workflow exists`);
    if (rec && wf === "complete" && ["started", "waiting_review"].includes(rec.status)) problems.push(`${id}: recorded as ${rec.status}, but the Workflow finished`);
    if (rec && wf === "errored") problems.push(`${id}: the Workflow errored; recorded as ${rec.status}`);
  }
  return problems;
}

/** The month before the given date, as YYYY-MM, in a time zone. */
export function localParts(date: Date, timeZone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(date).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), hour: Number(p.hour) };
}
export function previousMonth(year: number, month: number) {
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}
