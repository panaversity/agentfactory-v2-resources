// Lab 38, Task 4: the reference day. Wake on an event, re-plan when the facts change, and tell Farah only when something she must decide has changed (38.4, 38.5).
// Nothing is kept in memory between events: everything the next wake needs is in the record, so a restart loses nothing.
import { z } from "zod";
import { db } from "../db";
import books from "../../fixtures/ambient/books.json";
import { propose } from "./model";
import type { Message } from "./model";
import { receive, complete, note, inbox, type SourceEvent } from "./intake";
import { facts, checkOption, type BankLine, type Books, type Option } from "./money";
import { loadDuty } from "./duty";
import { charge, record } from "./identity";

const BOOKS = books as Books;
const ESTIMATE = 0.05; // what one model step may cost; charged against the limits before the call

/** The model's reply is a proposal. Zod checks its shape; checkOption checks its numbers. */
const Proposal = z.object({
  summary: z.string(),
  options: z.array(z.object({ id: z.string(), label: z.string(), payDate: z.string(), invoice: z.string(), amount: z.number() })).min(1),
  draftReply: z.string().min(1),
});

type AskWith = { messages: Message[]; previousResponseId?: string };
type Checked = Option & { label?: string; status: "active" | "withdrawn"; reason?: string };
type Rev = { facts: ReturnType<typeof facts>; options: Checked[]; draft: { to: string; body: string }; cost: number };

const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);
const hhmm = (at: string) => at.slice(11, 16).replace(":", "");

async function bankLines(env: Env, orgId: string): Promise<BankLine[]> {
  return db(env).query(`select id, at, kind, amount from bank_lines where org_id = $1 order by at`, [orgId]);
}

function check(f: Rev["facts"], options: (Option & { label?: string })[]): Checked[] {
  return options.map((o) => {
    const c = checkOption(f, o, BOOKS);
    return { id: o.id, label: o.label, payDate: o.payDate, invoice: o.invoice, amount: o.amount, status: c.ok ? "active" : "withdrawn", reason: c.ok ? undefined : c.reason };
  });
}

const activeIds = (o: Checked[]) => o.filter((x) => x.status === "active").map((x) => x.id).sort().join(",");

const SYSTEM: Message = { role: "system", content: "You are Brightline's accounts-payable worker. Propose options for the task as JSON: " +
  "{ summary, options: [{ id, label, payDate, invoice, amount }], draftReply }. Use only the facts you are given. Code checks every option." };

/** Ask the model for options, after checking the spending limits. Returns null if a limit stopped it. */
async function ask(env: Env, orgId: string, dutyId: string, taskId: string, step: string, day: string, w: AskWith) {
  const ok = await charge(env, { orgId, dutyId, taskId, cost: ESTIMATE, day });
  if (!ok.ok) return null;
  const reply = await propose(env, orgId, step, { dutyId, taskId, ...w });
  let parsed: z.infer<typeof Proposal>;
  try { parsed = Proposal.parse(JSON.parse(reply.text)); }
  catch { throw new Error(`the model's reply for ${step} is not a proposal: ${reply.text.slice(0, 120)}`); }
  return { proposal: parsed, cost: reply.cost, responseId: reply.responseId };
}

function revisionRows(t: { id: string }, n: number, rev: Rev) {
  return [
    { sql: `insert into revisions (task_id, revision, facts, options, draft, cost) values ($1, $2, $3, $4, $5, $6)`, params: [t.id, n, JSON.stringify(rev.facts), JSON.stringify(rev.options), JSON.stringify(rev.draft), Math.round(rev.cost * 100)] },
    { sql: `update tasks set revision = $1 where id = $2`, params: [n, t.id] },
  ];
}
async function saveRevision(env: Env, t: { id: string; orgId: string }, n: number, rev: Rev, extra: { sql: string; params: unknown[] }[] = []) {
  await db(env).transaction([...revisionRows(t, n, rev), ...extra]);
}

/** One notification per task, revision and kind: the key makes a second send impossible. The row is saved in the same
 *  transaction as the revision it announces, so a crash can never leave a revision without its notification. */
function notifyRow(t: { id: string; orgId: string }, n: number, kind: "alert" | "update", evt: SourceEvent) {
  return { sql: `insert into duty_notifications (key, org_id, task_id, revision, kind, at, event_id) values ($1, $2, $3, $4, $5, $6, $7)
    on conflict (key) do nothing`, params: [`${t.id}:r${n}:${kind}`, t.orgId, t.id, n, kind, evt.at, evt.id] };
}
/** The activity line for a notification, written once even if a resumed delivery gets here again. */
async function logNotify(env: Env, t: { id: string; orgId: string; dutyId: string }, n: number, kind: "alert" | "update", evt: SourceEvent, cost: number) {
  const seen = await db(env).query(`select 1 from activity where task_id = $1 and revision = $2 and kind = 'notify'`, [t.id, n]);
  if (!seen.length) await record(env, { orgId: t.orgId, dutyId: t.dutyId, taskId: t.id, revision: n, kind: "notify", detail: { kind, eventId: evt.id }, cost });
}

/** A supplier asks for something about an invoice: open a task, unless the same request is already one. */
async function onRequest(env: Env, orgId: string, dutyId: string, evt: SourceEvent) {
  const fingerprint = `${evt.invoice}|${evt.amount}|${evt.askDate}`;
  const [same] = await db(env).query(`select id from tasks where org_id = $1 and fingerprint = $2`, [orgId, fingerprint]);
  if (same) { await record(env, { orgId, dutyId, taskId: same.id, kind: "same-request", detail: { eventId: evt.id } }); return; }
  const taskId = `${orgId}:${dutyId}:${evt.invoice}`;
  const f = facts(BOOKS, await bankLines(env, orgId), evt.at);
  const request = { event: { supplier: evt.supplier, invoice: evt.invoice, amount: evt.amount, askDate: evt.askDate, text: evt.text }, facts: f };
  const got = await ask(env, orgId, dutyId, taskId, `${String(evt.invoice).toLowerCase()}-${hhmm(evt.at)}`, evt.at.slice(0, 10),
    { messages: [SYSTEM, { role: "user", content: JSON.stringify(request) }] });
  if (!got) return;
  const rev: Rev = { facts: f, options: check(f, got.proposal.options), draft: { to: String(evt.from), body: got.proposal.draftReply }, cost: got.cost };
  const t = { id: taskId, orgId, dutyId };
  // The task, its first revision and its alert are saved together or not at all: a crash in between leaves no task,
  // so the resumed delivery finds no fingerprint and does the whole step again.
  await db(env).transaction([
    { sql: `insert into tasks (id, org_id, duty_id, invoice, revision, status, fingerprint, opened_at) values ($1, $2, $3, $4, 0, 'open', $5, $6)`,
      params: [taskId, orgId, dutyId, evt.invoice, fingerprint, evt.at] },
    ...revisionRows(t, 1, rev), notifyRow(t, 1, "alert", evt),
  ]);
  await logNotify(env, t, 1, "alert", evt, got.cost);
}

/** The re-plan request, rebuilt from the task record alone: what was asked, every option so far with its status and reason,
 *  and the facts now. Nothing comes from a provider's conversation, so any qualified provider can continue the task. */
function replanRequest(t: { fingerprint: string }, options: Checked[], f: Rev["facts"], evt: SourceEvent): AskWith {
  const [invoice, amount, askDate] = String(t.fingerprint).split("|");
  const record = { task: { invoice, amount: Number(amount), askDate }, options, facts: f, change: { id: evt.id, kind: evt.kind, amount: evt.amount, at: evt.at } };
  return { messages: [SYSTEM, { role: "user", content: JSON.stringify(record) }] };
}

/** Money moved: re-check every open task that was opened before this line. Ask the model again only if no option still works. */
async function onMoney(env: Env, orgId: string, dutyId: string, evt: SourceEvent) {
  await db(env).query(`insert into bank_lines (id, org_id, at, kind, amount) values ($1, $2, $3, $4, $5) on conflict do nothing`,
    [evt.id, orgId, evt.at, evt.kind, evt.amount]);
  const open = await db(env).query(`select id, invoice, revision, fingerprint from tasks where org_id = $1 and duty_id = $2 and status = 'open' and opened_at < $3`, [orgId, dutyId, evt.at]);
  for (const t of open) {
    const [last] = await db(env).query(`select facts, options, draft from revisions where task_id = $1 and revision = $2`, [t.id, t.revision]);
    const before = parse(last.options) as Checked[], draft = parse(last.draft) as Rev["draft"];
    const f = facts(BOOKS, await bankLines(env, orgId), evt.at);
    if (f.balance === (parse(last.facts) as Rev["facts"]).balance) continue; // nothing she must decide has changed
    let options = check(f, before), cost = 0, body = draft.body;
    if (!options.some((o) => o.status === "active")) {
      const got = await ask(env, orgId, dutyId, t.id, `${String(t.invoice).toLowerCase()}-${hhmm(evt.at)}`, evt.at.slice(0, 10), replanRequest(t, options, f, evt));
      if (!got) continue;
      const fresh = check(f, got.proposal.options);
      options = [...options, ...fresh.filter((o) => !options.some((x) => x.id === o.id))];
      cost = got.cost; body = got.proposal.draftReply;
    }
    const n = Number(t.revision) + 1, task = { id: t.id as string, orgId, dutyId };
    const tell = activeIds(options) !== activeIds(before);
    // The revision and its update are saved together, so a resumed delivery never finds the new facts without the update.
    await saveRevision(env, task, n, { facts: f, options, draft: { to: draft.to, body }, cost }, tell ? [notifyRow(task, n, "update", evt)] : []);
    if (tell) await logNotify(env, task, n, "update", evt, cost);
    else await record(env, { orgId, dutyId, taskId: t.id, revision: n, kind: "revised-quietly", detail: { eventId: evt.id } });
  }
}

/** Run a list of events, in order. Each wake starts from the record; a restart in between changes nothing. */
export async function runDay(env: Env, events: SourceEvent[], opts: { now?: () => number } = {}) {
  for (const evt of events) {
    if (evt.kind === "restart") continue;
    const r = await receive(env, evt, { now: opts.now?.() });   // the worker's clock, not the event's
    if (r.status !== "new" && r.status !== "resume") continue;
    const duty = await loadDuty(env, r.orgId, r.dutyId);
    if (!duty || duty.status !== "active") { await complete(env, r.key); continue; }
    if (evt.kind === "brief") {
      const title = `Morning brief, ${evt.at.slice(0, 10)}`;
      if (!(await inbox(env, r.orgId)).some((i) => i.title === title)) await note(env, r.orgId, { taskId: `${r.orgId}:${r.dutyId}:brief`, title });
    }
    else if (evt.kind === "payment_request") await onRequest(env, r.orgId, r.dutyId, evt);
    else if (evt.source === "bank_feed") await onMoney(env, r.orgId, r.dutyId, evt);
    // bills and remittance advice are routine: recorded once by receive(), no model call, no alert
    await complete(env, r.key); // only now is the event done; a crash before this line is resumed by the next delivery
  }
}

export async function notifications(env: Env, orgId: string) {
  return (await db(env).query(`select task_id, at, kind, event_id, revision from duty_notifications where org_id = $1 order by at, revision`, [orgId]))
    .map((n: any) => ({ taskId: n.task_id, at: n.at, kind: n.kind, eventId: n.event_id, revision: n.revision }));
}

/** The task for an invoice, with its current revision's options. */
export async function task(env: Env, orgId: string, invoice: string) {
  const [t] = await db(env).query(`select id, revision, status from tasks where org_id = $1 and invoice = $2`, [orgId, invoice]);
  if (!t) return null;
  const [r] = await db(env).query(`select options, draft, facts from revisions where task_id = $1 and revision = $2`, [t.id, t.revision]);
  return { id: t.id as string, revision: Number(t.revision), status: t.status as string, options: parse(r.options) as Checked[], draft: parse(r.draft), facts: parse(r.facts) };
}
