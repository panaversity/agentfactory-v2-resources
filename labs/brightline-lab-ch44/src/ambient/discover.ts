// Lab 38, Task 10: proactive task discovery (38.2). The worker finds work nobody assigned, but only where its
// duties already look. Work inside a duty becomes a task for the morning brief. Work outside every duty becomes
// a proposed duty, with its evidence, that runs only after its owner accepts it.
import { db } from "../db";
import { StandingDuty } from "./duty";
import { note } from "./intake";

type Evt = { id: string; at: string; source: string; kind: string; amount?: number; due?: string; inReplyTo?: string; supplier?: string; invoice?: string; subject?: string };

const LARGE = 50000;          // a bill this size can squeeze payroll; Farah can change it
const NEAR_PAYROLL_DAYS = 3;  // "the same week as payroll"
const MONTHS_TO_PROPOSE = 3;  // one or two months is a coincidence; three is a pattern worth asking about
const FOLLOW_UP_WORKING_DAYS = 2;

const json = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);
const day = (iso: string) => iso.slice(0, 10);
const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

/** Weekdays after the question's date, up to and including asOf's date. */
function workingDaysSince(at: string, asOf: string) {
  let n = 0;
  for (let d = new Date(day(at) + "T00:00:00Z"); ; ) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.toISOString().slice(0, 10) > day(asOf)) return n;
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n++;
  }
}

async function activeDuties(env: Env, orgId: string) {
  const rows = await db(env).query(`select body, status from duties where org_id = $1 and status = 'active'`, [orgId]);
  return rows.map((r: any) => StandingDuty.parse({ ...json(r.body), status: r.status }));
}

export async function discover(env: Env, orgId: string, events: Evt[], opts: { asOf: string }) {
  const duties = await activeDuties(env, orgId);
  if (!duties.length) return { tasks: [], proposals: [] };
  // Rule 1: look only where a duty already looks. Finding work is not a reason to open a new source.
  const watched = new Set(duties.flatMap((d) => d.sources as string[]));
  const seen = events.filter((e) => watched.has(e.source) && e.at <= opts.asOf);
  const home = duties[0];

  // Rule 2: a supplier question nobody answered is work inside the duty: a task in the brief, not an alert.
  const answered = new Set(seen.filter((e) => e.kind === "reply" && e.inReplyTo).map((e) => e.inReplyTo));
  const tasks = [];
  for (const q of seen.filter((e) => e.kind === "question" && !answered.has(e.id))) {
    if (workingDaysSince(q.at, opts.asOf) < FOLLOW_UP_WORKING_DAYS) continue;
    const key = `${orgId}:${home.id}:follow-up:${q.id}`;
    const [fresh] = await db(env).query(`insert into discovered (key, org_id) values ($1, $2) on conflict do nothing returning key`, [key, orgId]);
    if (!fresh) continue;
    const t = { kind: "follow-up", dutyId: home.id, eventId: q.id, notify: "brief" as const, title: `Follow up: ${q.supplier} asked "${q.subject}" and nobody has answered` };
    await note(env, orgId, { taskId: `follow-up:${q.id}`, title: t.title });
    tasks.push(t);
  }

  // Rule 3: a pattern no duty covers becomes a proposal, never a running duty.
  const payrolls = seen.filter((e) => e.source === "bank_feed" && e.kind === "payroll");
  const evidence: string[] = [], months = new Set<string>();
  for (const p of payrolls) {
    const bills = seen.filter((b) => b.kind === "bill" && (b.amount ?? 0) >= LARGE && b.due && daysApart(b.due, day(p.at)) <= NEAR_PAYROLL_DAYS);
    if (!bills.length) continue;
    months.add(day(p.at).slice(0, 7));
    evidence.push(p.id, ...bills.map((b) => b.id));
  }
  const proposals = [];
  const kindKey = `${orgId}:payroll-week-bills:ap_mail+bank_feed`;
  if (months.size >= MONTHS_TO_PROPOSE && !(await blocked(env, kindKey, opts.asOf))) {
    const n = Number((await db(env).query(`select count(*) as n from duty_proposals where kind_key = $1`, [kindKey]))[0].n);
    const id = n ? `payroll-week-bills-${n + 1}` : "payroll-week-bills";
    const plainWords = `In each of the last ${months.size} months, a supplier bill of ${LARGE.toLocaleString("en-US")} or more fell due within ${NEAR_PAYROLL_DAYS} days of payroll. ` +
      `Shall I take a new duty? Every month, three working days before payroll, I will list the supplier bills due that week and the balance left after payroll. ` +
      `I will not pay, change the payment run or write to a supplier without asking you.`;
    const draft = StandingDuty.parse({
      id, orgId, owner: home.owner, scope: ["supplier bills due in payroll week", "payroll"], sources: ["ap_mail", "bank_feed"],
      schedule: "30 7 * * 1-5", events: ["supplier_email", "bank_transaction"], quietHours: home.quietHours,
      needsApproval: ["pay", "change_run", "send"], targetLevel: 1, status: "proposed", proposedBy: "worker",
    });
    // No address points at a proposed duty, and runDay skips anything not active: it cannot wake.
    await db(env).transaction([
      { sql: `insert into duties (org_id, id, owner, status, body) values ($1, $2, $3, 'proposed', $4)`, params: [orgId, id, home.owner, JSON.stringify(draft)] },
      { sql: `insert into duty_proposals (org_id, duty_id, kind_key, plain_words, evidence, status) values ($1, $2, $3, $4, $5, 'proposed')`, params: [orgId, id, kindKey, plainWords, JSON.stringify(evidence)] },
    ]);
    await note(env, orgId, { taskId: `proposal:${id}`, title: "A new duty, proposed for your decision", body: plainWords });
    proposals.push({ dutyId: id, plainWords, evidence });
  }
  return { tasks, proposals };
}

/** Rule 4: one proposal of a kind at a time; a declined one waits until its date has passed. */
async function blocked(env: Env, kindKey: string, asOf: string) {
  const rows = await db(env).query(`select status, suppress_until from duty_proposals where kind_key = $1`, [kindKey]);
  return rows.some((r: any) => r.status === "proposed" || r.status === "accepted" || (r.status === "declined" && day(asOf) < r.suppress_until));
}

async function decide(env: Env, orgId: string, dutyId: string, by: string, to: "accepted" | "declined", until?: string) {
  const [r] = await db(env).query(`select p.status, d.owner from duty_proposals p join duties d on d.org_id = p.org_id and d.id = p.duty_id where p.org_id = $1 and p.duty_id = $2`, [orgId, dutyId]);
  if (!r) return { ok: false, reason: `no proposal ${dutyId} for ${orgId}` };
  if (r.status !== "proposed") return { ok: false, reason: `already ${r.status}` };
  if (by !== r.owner) return { ok: false, reason: `${by} does not own this duty; ${r.owner} does` };
  const status = to === "accepted" ? "active" : "cancelled";
  await db(env).transaction([
    { sql: `update duty_proposals set status = $1, suppress_until = $2 where org_id = $3 and duty_id = $4`, params: [to, until ?? null, orgId, dutyId] },
    { sql: `update duties set status = $1 where org_id = $2 and id = $3`, params: [status, orgId, dutyId] },
    { sql: `insert into duty_changes (org_id, duty_id, status, changed_by) values ($1, $2, $3, $4)`, params: [orgId, dutyId, status, by] },
  ]);
  return { ok: true };
}

/** Only the owner accepts. An accepted duty starts at level 1, Observe, whatever the worker reached elsewhere. */
export const accept = (env: Env, orgId: string, dutyId: string, o: { by: string }) => decide(env, orgId, dutyId, o.by, "accepted");
export const decline = (env: Env, orgId: string, dutyId: string, o: { by: string; until: string }) => decide(env, orgId, dutyId, o.by, "declined", o.until);

/** Rule 5: discovery is measured like alerts. Mostly declined means noise. */
export async function stats(env: Env, orgId: string) {
  const rows = await db(env).query(`select status from duty_proposals where org_id = $1`, [orgId]);
  const c = (s: string) => rows.filter((r: any) => r.status === s).length;
  return { made: rows.length, accepted: c("accepted"), declined: c("declined") };
}
