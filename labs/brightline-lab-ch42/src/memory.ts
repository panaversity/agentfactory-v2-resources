// Lab 36 answer key, Steps 1 and 2: experience records, memories, and search that checks permission first.
import { db } from "./db";
import { embed, similarity } from "./embed";
import type { TrustedContext } from "./contract";

export type Experience = {
  assignmentId: string; correlationId?: string; month: string; release: string; model: string;
  invoice: string; po?: string; supplier?: string; layout?: string; outcome: "accepted" | "rejected" | "failed";
  corrections: { field: string; from: string; to: string; by: string; why: string }[];
  mandatoryApproval: boolean; reviewMinutes: number; firstPassRight?: boolean | null; critical?: boolean;
  costUsd: number; notes?: string; source?: "work" | "replay" | "canary";
};

/** One record per assignment, keyed by the assignment ID: a replay writes nothing new. */
export async function recordExperience(env: Env, ctx: TrustedContext, e: Experience): Promise<boolean> {
  const rows = await db(env).query(`insert into experience_records (id, tenant_id, worker_id, assignment_id, correlation_id, month, release,
      model, invoice, po, supplier, layout, outcome, corrections, mandatory_approval, review_minutes, first_pass_right, critical, cost_usd, notes, source)
    values ($1, $2, $3, $1, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
    on conflict (assignment_id) do nothing returning id`,
    [e.assignmentId, ctx.tenantId, ctx.workerId, e.correlationId ?? null, e.month, e.release, e.model, e.invoice, e.po ?? null,
     e.supplier ?? null, e.layout ?? null, e.outcome, e.corrections, e.mandatoryApproval ? 1 : 0, e.reviewMinutes,
     e.firstPassRight === undefined || e.firstPassRight === null ? null : e.firstPassRight ? 1 : 0, e.critical ? 1 : 0,
     e.costUsd.toFixed(6), e.notes ?? null, e.source ?? "work"]);
  return rows.length > 0;
}

/** Load a month of recorded work (the lab's fixture) as experience records. */
export async function loadMonth(env: Env, ctx: TrustedContext, month: { month: string; records: any[] }) {
  let written = 0;
  for (const r of month.records) {
    // The recording is ap-acme's month. Another worker (a test's own) gets its own copies of the IDs.
    const assignmentId = ctx.workerId === "ap-acme" ? r.assignmentId : `${r.assignmentId}-${ctx.workerId}`;
    if (await recordExperience(env, ctx, { ...r, assignmentId, month: month.month, correlationId: `corr-${assignmentId.slice(4)}` })) written++;
  }
  return { written };
}

/** Make a verified memory from an approved candidate, with its provenance, approver and expiry. */
export async function verifyMemory(env: Env, c: any, approver: string) {
  const b = typeof c.body === "string" ? JSON.parse(c.body) : c.body;
  await db(env).query(`insert into memories (id, tenant_id, worker_id, kind, scope, subject, body, embedding, candidate_id, evidence,
      approved_by, approved_at, valid_until, status) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, current_timestamp, $12, 'verified')
    on conflict (id) do nothing`,
    [c.id, c.tenant_id, c.worker_id, b.memoryKind, b.scope, b.subject, b.body, embed(`${b.subject} ${b.body}`), c.id, c.evidence, approver, b.validUntil ?? null]);
  await db(env).query(`insert into memory_versions (memory_id, version, body, status, reason, by_whom) values ($1, 1, $2, 'verified', $3, $4)
    on conflict (memory_id, version) do nothing`, [c.id, b.body, `approved candidate ${c.id}`, approver]);
}

/** Change a memory's status, keeping its history. */
export async function setMemoryStatus(env: Env, id: string, status: "expired" | "revoked", reason: string, by: string) {
  const [v] = await db(env).query(`select coalesce(max(version), 0) as v from memory_versions where memory_id = $1`, [id]);
  const [m] = await db(env).query(`select body from memories where id = $1`, [id]);
  if (!m) return;
  await db(env).query(`update memories set status = $2 where id = $1`, [id, status]);
  await db(env).query(`insert into memory_versions (memory_id, version, body, status, reason, by_whom) values ($1, $2, $3, $4, $5, $6)`,
    [id, Number(v.v) + 1, m.body, status, reason, by]);
}

/** Search: filter by tenant, status, validity, scope and release first, then rank by meaning.
 *  On Neon, the ranking is `order by embedding <=> $n` in the same query; the stand-in ranks in code. */
export async function searchMemories(env: Env, ctx: TrustedContext, query: string,
    opts: { scopes?: string[]; memoryIds?: string[]; limit?: number; role?: string } = {}) {
  const scopes = opts.scopes ?? ["supplier", "procedure", "company"];
  const rows = await db(env, opts.role).query(`select id, body, scope, subject, embedding from memories
    where tenant_id = $1 and status = 'verified' and (valid_until is null or valid_until > current_timestamp)`, [ctx.tenantId]);
  const q = embed(query);
  return rows
    .filter((r: any) => scopes.includes(r.scope))
    .filter((r: any) => !opts.memoryIds || opts.memoryIds.includes(r.id))     // only what this release uses
    .map((r: any) => ({ id: r.id as string, body: r.body as string, score: similarity(q, typeof r.embedding === "string" ? JSON.parse(r.embedding) : r.embedding) }))
    .sort((a: any, b: any) => b.score - a.score)
    .slice(0, opts.limit ?? 8);
}
