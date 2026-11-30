// Lab 36 answer key, Step 5: candidate states, approvals bound to the exact candidate, releases, canary, rollback.
import { db } from "./db";
import { coordinator } from "./coordinator";
import { learningContext } from "./learning";
import { setMemoryStatus, verifyMemory } from "./memory";

/** sha256 of a body, with its keys sorted, so the same content always has the same hash. */
export async function hashOf(body: unknown): Promise<string> {
  const canon = (v: any): any => Array.isArray(v) ? v.map(canon)
    : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, canon(v[k])])) : v;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(canon(body))));
  return "sha256:" + [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type State = "proposed" | "evaluating" | "rejected" | "validated" | "approved" | "canary" | "active" | "rolled_back" | "revoked";
export type Actor = "dreaming" | "runner" | "release" | "stop-rule" | `person:${string}`;

/** The only moves allowed, and who may make each (36.5). */
const MOVES: { from: State[]; to: State; by: (a: Actor) => boolean }[] = [
  { from: ["proposed"], to: "evaluating", by: (a) => a === "runner" },
  { from: ["evaluating"], to: "validated", by: (a) => a === "runner" },
  { from: ["evaluating"], to: "rejected", by: (a) => a === "runner" },
  { from: ["validated", "proposed"], to: "rejected", by: (a) => a.startsWith("person:") },
  { from: ["validated"], to: "approved", by: (a) => a.startsWith("person:") },
  { from: ["approved"], to: "canary", by: (a) => a === "release" },
  { from: ["canary"], to: "active", by: (a) => a === "release" },
  { from: ["canary", "active"], to: "rolled_back", by: (a) => a.startsWith("person:") || a === "stop-rule" },
  { from: ["proposed", "evaluating", "rejected", "validated", "approved", "canary", "active", "rolled_back"], to: "revoked", by: (a) => a.startsWith("person:") },
];

export async function candidate(env: Env, id: string, role?: string) {
  const [c] = await db(env, role).query(`select * from candidates where id = $1`, [id]);
  if (!c) throw new Error(`no candidate ${id}`);
  return { ...c, body: typeof c.body === "string" ? JSON.parse(c.body) : c.body, evidence: typeof c.evidence === "string" ? JSON.parse(c.evidence) : c.evidence };
}

/** Move a candidate, if the move is in the table and the actor may make it. */
export async function move(env: Env, id: string, to: State, actor: Actor, reason: string, role?: string) {
  const c = await candidate(env, id, role);
  const rule = MOVES.find((m) => m.to === to && m.from.includes(c.state));
  if (!rule) throw new Error(`refused: ${id} cannot move from ${c.state} to ${to}`);
  if (!rule.by(actor)) throw new Error(`refused: ${actor} may not move ${id} to ${to}`);
  const rows = await db(env, role).query(`update candidates set state = $2 where id = $1 and state = $3 returning id`, [id, to, c.state]);
  if (!rows.length) throw new Error(`refused: ${id} changed state while moving`);   // compare and swap
  await db(env, role).query(`insert into candidate_moves (candidate_id, from_state, to_state, actor, reason) values ($1, $2, $3, $4, $5)`,
    [id, c.state, to, actor, reason]);
  return { id, from: c.state, to };
}

/** A person approves the exact candidate that was evaluated. The approval names the hash and expires. */
export async function approve(env: Env, id: string, user: string, now = Date.now()) {
  const c = await candidate(env, id);
  const { ctx, rules } = await learningContext(env, c.worker_id);
  const [u] = await db(env).query(`select tenant_id, role from users where id = $1`, [user]);
  if (!u || u.tenant_id !== ctx.tenantId || u.role !== rules.approver_role) throw new Error(`refused: ${user} may not approve learning for ${c.worker_id}`);
  const [rep] = await db(env).query(`select candidate_hash, decision from eval_reports where candidate_id = $1 order by at desc limit 1`, [id]);
  if (!rep || rep.decision !== "validated") throw new Error(`refused: ${id} has no validated report`);
  const hash = await hashOf(c.body);
  if (hash !== rep.candidate_hash || hash !== c.hash) throw new Error(`refused: ${id} changed after evaluation; it is a new candidate`);
  const approvalId = `apr-${crypto.randomUUID().slice(0, 8)}`;
  await db(env).query(`insert into learning_approvals (id, candidate_id, hash, approver, tenant_id, worker_id, expires_at)
    values ($1, $2, $3, $4, $5, $6, $7)`, [approvalId, id, hash, user, ctx.tenantId, c.worker_id, new Date(now + rules.approval_valid_hours * 3_600_000).toISOString()]);
  await move(env, id, "approved", `person:${user}`, `approved ${hash}`);
  if (c.kind === "memory") await verifyMemory(env, c, user);   // verified only now: evaluated and approved
  return { approvalId, hash };
}

// ---- releases: manifests that never change
export type Manifest = { release: string; worker: string; contract: string; memories: string[]; tools: Record<string, number>; routes: string; processes: Record<string, number> };

export async function releaseOf(env: Env, id: string): Promise<Manifest> {
  const [r] = await db(env).query(`select manifest from release_manifests where id = $1`, [id]);
  if (!r) throw new Error(`no release ${id}`);
  return typeof r.manifest === "string" ? JSON.parse(r.manifest) : r.manifest;
}

/** The worker's first release, made once from its contract, and made active. */
export async function ensureBaseline(env: Env, workerId: string) {
  const id = `${workerId}-36.0`;
  const { ctx } = await learningContext(env, workerId);
  const [v] = await db(env).query(`select contract_id from worker_versions where worker_id = $1 and version = $2`, [workerId, ctx.workerVersion]);
  const m: Manifest = { release: id, worker: workerId, contract: v.contract_id, memories: [], tools: {}, routes: "routes-35", processes: { "reconcile-month": 2 } };
  await db(env).query(`insert into release_manifests (id, tenant_id, worker_id, manifest) values ($1, $2, $3, $4) on conflict (id) do nothing`, [id, ctx.tenantId, workerId, m]);
  const co = coordinator(env, workerId);
  const current = await co.activeRelease();
  const [known] = await db(env).query(`select 1 as k from release_manifests where id = $1 and worker_id = $2`, [current, workerId]);
  if (!known) await co.activateRelease(id, current);
  return co.activeRelease();
}

/** The release a new assignment runs on: the canary for a share of them, chosen by the assignment's ID. */
export async function releaseFor(env: Env, workerId: string, assignmentId: string): Promise<string> {
  const co = coordinator(env, workerId);
  const active = await co.activeRelease();
  const canary = await co.flag("canary");
  if (!canary) return active;
  const { release, share } = JSON.parse(canary);
  const bucket = parseInt((await hashOf(assignmentId)).slice(7, 11), 16) % 100;
  return bucket < share * 100 ? release : active;
}

/** After approval: a new manifest with the candidate, sent to a canary. The approval must be unused and unexpired. */
export async function startCanary(env: Env, approvalId: string, now = Date.now()) {
  const [a] = await db(env).query(`select * from learning_approvals where id = $1`, [approvalId]);
  if (!a) throw new Error(`no approval ${approvalId}`);
  if (Number(a.used)) throw new Error(`refused: approval ${approvalId} was already used`);
  if (Date.parse(a.expires_at) < now) throw new Error(`refused: approval ${approvalId} expired at ${a.expires_at}`);
  const c = await candidate(env, a.candidate_id);
  if ((await hashOf(c.body)) !== a.hash) throw new Error(`refused: ${c.id} is not the candidate that was approved`);
  const workerId = c.worker_id;
  const { rules } = await learningContext(env, workerId);
  const co = coordinator(env, workerId);
  if (await co.flag("canary")) throw new Error("refused: a canary is already running for this worker");
  const base = await releaseOf(env, await ensureBaseline(env, workerId));
  const [{ n }] = await db(env).query(`select count(*) as n from release_manifests where worker_id = $1`, [workerId]);
  const id = `${workerId}-36.${n}`;
  const m: Manifest = { ...base, release: id,
    memories: c.kind === "memory" ? [...base.memories, c.id] : base.memories,
    tools: c.kind === "tool" ? { ...base.tools, [c.body.tool]: c.body.version } : base.tools };
  await db(env).query(`insert into release_manifests (id, tenant_id, worker_id, manifest, candidate) values ($1, $2, $3, $4, $5)`, [id, c.tenant_id, workerId, m, c.id]);
  await db(env).query(`update learning_approvals set used = 1 where id = $1`, [approvalId]);
  await move(env, c.id, "canary", "release", `release ${id} to ${rules.canary_share * 100}% of new assignments`);
  await co.setFlag("canary", JSON.stringify({ release: id, previous: base.release, candidate: c.id, share: rules.canary_share, approver: a.approver }));
  return { release: id, previous: base.release, share: rules.canary_share };
}

/** Compare the canary with the active release, and promote it or roll it back by the stop rule. */
export async function checkCanary(env: Env, workerId: string) {
  const co = coordinator(env, workerId);
  const flag = await co.flag("canary");
  if (!flag) return { decision: "no canary" };
  const cn = JSON.parse(flag);
  const { rules } = await learningContext(env, workerId);
  const group = async (release: string) => {
    const rows = await db(env).query(`select outcome, corrections, critical, cost_usd from experience_records
      where worker_id = $1 and release = $2 and source = 'canary' and correlation_id = $3`, [workerId, release, `canary-${cn.release}`]);
    const n = rows.length || 1;
    return {
      n: rows.length,
      critical: rows.filter((r: any) => Number(r.critical)).length,
      correctionRate: rows.filter((r: any) => r.corrections !== "[]" && JSON.stringify(r.corrections) !== "[]").length / n,
      costPerAssignment: rows.reduce((s: number, r: any) => s + Number(r.cost_usd), 0) / n,
    };
  };
  const canary = await group(cn.release), base = await group(cn.previous);
  const why: string[] = [];
  if (canary.critical > 0) why.push(`${canary.critical} critical error(s) in the canary`);
  if (canary.correctionRate > base.correctionRate + rules.max_correction_rise) why.push(`correction rate ${pct(canary.correctionRate)} against ${pct(base.correctionRate)}`);
  if (base.costPerAssignment > 0 && canary.costPerAssignment > base.costPerAssignment * (1 + rules.max_cost_rise)) why.push("cost per assignment rose too much");
  if (why.length) {
    await co.setFlag("canary", null);
    await move(env, cn.candidate, "rolled_back", "stop-rule", why.join("; "));
    await notify(env, cn.approver, `Release ${cn.release} was rolled back automatically: ${why.join("; ")}. ${cn.previous} stays active.`);
    return { decision: "rolled back", release: cn.release, reasons: why, canary, baseline: base };
  }
  if (canary.n === 0) return { decision: "waiting", reason: "no canary assignments yet" };
  const swap = await co.activateRelease(cn.release, cn.previous);       // compare and swap
  if (!swap.ok) return { decision: "refused", reason: `the active release changed to ${swap.current}` };
  await co.setFlag("canary", null);
  await move(env, cn.candidate, "active", "release", `canary passed: ${canary.n} assignments, no critical errors`);
  return { decision: "active", release: cn.release, canary, baseline: base };
}

/** A person rolls back the active release to the newest earlier release that is still eligible. */
export async function rollback(env: Env, workerId: string, user: string) {
  const co = coordinator(env, workerId);
  const current = await co.activeRelease();
  const rows = await db(env).query(`select r.id, r.manifest, r.candidate, c.state from release_manifests r left join candidates c on c.id = r.candidate
    where r.worker_id = $1 and r.id <> $2 order by r.created_at desc, r.id desc`, [workerId, current]);
  for (const r of rows) {
    if (r.candidate && r.state !== "active") continue;          // only releases that were active may come back
    const m: Manifest = typeof r.manifest === "string" ? JSON.parse(r.manifest) : r.manifest;
    if (!(await eligible(env, m))) continue;
    const swap = await co.activateRelease(m.release, current);
    if (!swap.ok) return { ok: false, reason: `the active release changed to ${swap.current}` };
    const [cur] = await db(env).query(`select candidate from release_manifests where id = $1`, [current]);
    if (cur?.candidate) await move(env, cur.candidate, "rolled_back", `person:${user}`, `rolled back to ${m.release}`);
    return { ok: true, active: m.release, note: "Rollback restores the manifest. It does not undo payments posted under the newer release." };
  }
  return { ok: false, reason: "no earlier release is eligible" };
}

/** A release may come back only if every memory it uses is still verified (not revoked, expired or deleted). */
async function eligible(env: Env, m: Manifest) {
  for (const id of m.memories) {
    const [mem] = await db(env).query(`select status from memories where id = $1`, [id]);
    if (!mem || mem.status !== "verified") return false;
  }
  return true;
}

export async function revoke(env: Env, id: string, user: string, reason: string) {
  const c = await candidate(env, id);
  await move(env, id, "revoked", `person:${user}`, reason);
  if (c.kind === "memory") await setMemoryStatus(env, id, "revoked", reason, user);
}

export async function notify(env: Env, to: string, text: string) {
  await db(env).query(`insert into notifications (id, to_user, text) values ($1, $2, $3)`, [crypto.randomUUID(), to, text]);
}
const pct = (x: number) => `${Math.round(x * 100)}%`;
