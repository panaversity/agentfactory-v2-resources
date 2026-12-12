// Lab 35 answer key, Steps 2, 6 and 7: the control plane API, sessions, assignments,
// the correlation trace, and the tenant walls around files and search.
import { db } from "./db";
import { accounting } from "./accounting";
import { coordinator } from "./coordinator";
import { record } from "./contract";
import { sign, unsign } from "./sign";
import { releaseFor } from "./evolution";

export type Session = { user: string; tenantId: string; role: string };

/** A signed-in session. The tenant comes from the users table, never from the token's text or a body. */
export async function session(req: Request, env: Env): Promise<Session | null> {
  const h = req.headers.get("authorization") ?? "";
  const t = await unsign<{ kind: string; user: string; exp: number }>(h.replace(/^Bearer /, ""), env.APPROVAL_SECRET);
  if (!t || t.kind !== "session" || t.exp < Date.now()) return null;
  const [u] = await db(env).query(`select tenant_id, role from users where id = $1`, [t.user]);
  return u ? { user: t.user, tenantId: u.tenant_id, role: u.role } : null;
}
/** Sign in (the lab's stand-in for a real sign-in page). */
export const signIn = (env: Env, user: string, hours = 8) => sign({ kind: "session", user, exp: Date.now() + hours * 3_600_000 }, env.APPROVAL_SECRET);

const refused = async (env: Env, s: Session | null, action: string, reason: string, status = 404) => {
  await record(env, { tenantId: s?.tenantId }, action, "deny", reason);
  return Response.json({ error: "not found or not allowed" }, { status }); // say nothing about the other company
};

/** A worker of the session's own tenant, or null. Every query is filtered by the trusted tenant. */
async function ownWorker(env: Env, s: Session, id: string) {
  const [w] = await db(env).query(`select * from platform_workers where id = $1 and tenant_id = $2`, [id, s.tenantId]);
  return w ?? null;
}

export async function controlPlane(req: Request, env: Env, parts: string[]): Promise<Response> {
  const s = await session(req, env);
  if (!s) return Response.json({ error: "sign in first" }, { status: 401 });
  const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const d = db(env);
  const [what, id, action] = parts;

  if (what === "workers" && !id && req.method === "GET")
    return Response.json(await d.query(`select id, role, status, current_version from platform_workers where tenant_id = $1 order by id`, [s.tenantId]));

  if (what === "workers" && !id && req.method === "POST") {
    const [c] = await d.query(`select id from contracts where id = $1 and tenant_id = $2`, [body.contractId, s.tenantId]);
    if (!c) return refused(env, s, "route:control-plane:create", `contract ${body.contractId} is not ${s.tenantId}'s`);
    await d.query(`insert into platform_workers (id, tenant_id, role, status, current_version) values ($1, $2, $3, 'active', 1)
      on conflict (id) do nothing`, [body.id, s.tenantId, body.role ?? "accounts-payable"]);
    await d.query(`insert into worker_versions (worker_id, version, contract_id, release, created_by) values ($1, 1, $2, $3, $4)
      on conflict (worker_id, version) do nothing`, [body.id, body.contractId, body.release ?? "35.1", s.user]);
    return Response.json(await ownWorker(env, s, body.id) ?? { error: "that worker ID belongs to someone else" });
  }

  if (what === "workers" && id) {
    const w = await ownWorker(env, s, id);
    if (!w) return refused(env, s, `route:control-plane:${action ?? "read"}`, `worker ${id} is not ${s.tenantId}'s`);
    if (!action) return Response.json(w);
    if (w.status === "retired") return Response.json({ error: "retired is final" }, { status: 409 });
    if (action === "suspend") {
      await d.query(`update platform_workers set status = 'suspended' where id = $1`, [id]);
      await coordinator(env, id).revoke(body.reason ?? "suspended", s.user);   // stops open conversations too
    } else if (action === "resume") {
      await d.query(`update platform_workers set status = 'active' where id = $1`, [id]);
      await coordinator(env, id).unrevoke(s.user);
    } else if (action === "retire") {
      await d.query(`update platform_workers set status = 'retired' where id = $1`, [id]);
      await coordinator(env, id).revoke("retired", s.user);
    } else if (action === "versions") {
      const [c] = await d.query(`select id from contracts where id = $1 and tenant_id = $2`, [body.contractId, s.tenantId]);
      if (!c) return refused(env, s, "route:control-plane:version", `contract ${body.contractId} is not ${s.tenantId}'s`);
      const v = Number(w.current_version) + 1;
      await d.query(`insert into worker_versions (worker_id, version, contract_id, release, created_by) values ($1, $2, $3, $4, $5)`,
        [id, v, body.contractId, body.release ?? `35.${v}`, s.user]);
      await d.query(`update platform_workers set current_version = $1 where id = $2`, [v, id]);
    } else return Response.json({ error: "unknown action" }, { status: 400 });
    return Response.json(await ownWorker(env, s, id));
  }

  if (what === "assignments" && req.method === "POST") return Response.json(...(await assign(env, s, body)));

  return Response.json({ error: "not found" }, { status: 404 });
}

/** Create an assignment once, for an active worker of the session's tenant, and start its conversation. */
export async function assign(env: Env, s: Session, b: { workerId: string; kind?: string; subject: string; idemKey: string }):
    Promise<[any, ResponseInit?]> {
  const w = await ownWorker(env, s, b.workerId);
  if (!w) { await refused(env, s, "route:assignment", `worker ${b.workerId} is not ${s.tenantId}'s`); return [{ error: "not found or not allowed" }, { status: 404 }]; }
  if (w.status !== "active") return [{ error: `worker ${b.workerId} is ${w.status}; no new assignments` }, { status: 409 }];
  const id = `asg-${crypto.randomUUID().slice(0, 8)}`;
  const rows = await db(env).query(`insert into assignments (id, tenant_id, worker_id, worker_version, idem_key, kind, subject, correlation_id, conversation, status)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'open') on conflict (tenant_id, idem_key) do nothing returning id`,
    [id, s.tenantId, w.id, Number(w.current_version), b.idemKey, b.kind ?? "invoice", b.subject, `corr-${id.slice(4)}`, `${s.tenantId}-${id}`]);
  const [a] = await db(env).query(`select * from assignments where tenant_id = $1 and idem_key = $2`, [s.tenantId, b.idemKey]);
  if (rows.length) {   // new: bind the conversation to its trusted context, then hand it the work
    const conv = env.AP_WORKER.getByName(a.conversation);
    const release = await releaseFor(env, a.worker_id, a.id);   // Lab 36: the canary takes a share of new assignments
    await conv.bind({ tenantId: a.tenant_id, workerId: a.worker_id, workerVersion: Number(a.worker_version), assignmentId: a.id, correlationId: a.correlation_id, release });
    await conv.submit(`Pay invoice ${a.subject}`, a.id);
  }
  return [{ ...a, created: rows.length > 0 }];
}

/** Files: one prefix per tenant, built from the trusted tenant. */
export async function file(req: Request, env: Env, key: string) {
  const s = await session(req, env);
  if (!s) return Response.json({ error: "sign in first" }, { status: 401 });
  if (!key.startsWith(`${s.tenantId}/`)) return refused(env, s, "route:file", `file ${key} is outside ${s.tenantId}/`);
  const o = await env.FILES.get(key);
  return o ? new Response(o.body) : Response.json({ error: "not found" }, { status: 404 });
}

/** Search: only the signed-in tenant's invoices, whatever the query names. */
export async function search(req: Request, env: Env, q: string) {
  const s = await session(req, env);
  if (!s) return Response.json({ error: "sign in first" }, { status: 401 });
  return Response.json(accounting.search(s.tenantId, q));
}

/** Step 6: everything about one correlation ID, in time order, with its cost. */
export async function trace(env: Env, correlationId: string, tenantId: string) {
  const d = db(env);
  const [a] = await d.query(`select * from assignments where correlation_id = $1 and tenant_id = $2`, [correlationId, tenantId]);
  if (!a) return null;
  const rows: { at: string; what: string; detail: string; costUsd: number }[] = [
    { at: a.created_at, what: "assignment", detail: `${a.id}: ${a.kind} ${a.subject} to ${a.worker_id} v${a.worker_version}`, costUsd: 0 }];
  for (const u of await d.query(`select * from usage where correlation_id = $1 order by at`, [correlationId]))
    rows.push({ at: u.at, what: `model:${u.activity}`, detail: `${u.model}, ${u.input_tokens} in, ${u.output_tokens} out`, costUsd: Number(u.cost_usd) });
  for (const x of await d.query(`select * from decisions where correlation_id = $1 order by at`, [correlationId]))
    rows.push({ at: x.at, what: `decision:${x.action}`, detail: `${x.result}: ${x.reason}`, costUsd: 0 });
  for (const e of await d.query(`select * from process_events where body::text like $1 order by at`, [`%${correlationId}%`]))
    rows.push({ at: e.at, what: `process:${e.kind}`, detail: e.process_id, costUsd: 0 });
  rows.sort((x, y) => String(x.at).localeCompare(String(y.at)));
  return { correlationId, assignment: a.id, rows, totalUsd: Number(rows.reduce((s, r) => s + r.costUsd, 0).toFixed(6)) };
}
