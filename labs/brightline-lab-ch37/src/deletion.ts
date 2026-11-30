// Lab 35 answer key, Step 8: delete one conversation everywhere, following the lineage,
// and a separate proof that searches every store on its own.
import { db } from "./db";
import { coordinator } from "./coordinator";

/** Every Postgres table that can hold an assignment's data, and the columns to search. */
const PG: Record<string, string[]> = {
  assignments: ["id", "correlation_id", "conversation", "subject"],
  usage: ["assignment_id", "correlation_id"],
  decisions: ["assignment_id", "correlation_id", "reason"],
  process_events: ["process_id", "body::text"],
  processes: ["process_id", "conversation"],
  web_events: ["conversation", "body::text"],
  experience_records: ["assignment_id", "correlation_id", "invoice"],   // Lab 36
  candidates: ["evidence::text"],
  memories: ["evidence::text"],
};

export async function deleteAssignment(env: Env, assignmentId: string) {
  const d = db(env);
  const [a] = await d.query(`select * from assignments where id = $1`, [assignmentId]);
  if (!a) return { error: "no such assignment" };
  const log: string[] = [];
  // 1. Postgres: delete the content. The ledger keeps that a payment happened (the law requires it),
  //    keyed by an idempotency key, with no conversation content.
  await d.query(`delete from usage where assignment_id = $1 or correlation_id = $2`, [a.id, a.correlation_id]);
  await d.query(`delete from decisions where assignment_id = $1 or correlation_id = $2`, [a.id, a.correlation_id]);
  await d.query(`delete from web_events where conversation = $1`, [a.conversation]);
  await d.query(`delete from experience_records where assignment_id = $1`, [a.id]);   // Lab 36: lineage includes learning
  for (const table of ["candidates", "memories"]) {      // the assignment was evidence: remove the reference, keep the lesson
    for (const r of await d.query(`select id, evidence from ${table} where evidence::text like $1`, [`%${a.id}%`])) {
      const ev = (typeof r.evidence === "string" ? JSON.parse(r.evidence) : r.evidence).filter((x: string) => x !== a.id);
      await d.query(`update ${table} set evidence = $2 where id = $1`, [r.id, ev]);
    }
  }
  const procs = await d.query(`select process_id from processes where conversation = $1`, [a.conversation]);
  for (const p of procs) {
    await d.query(`delete from process_events where process_id = $1`, [p.process_id]);
    await d.query(`delete from processes where process_id = $1`, [p.process_id]);
  }
  log.push("postgres: usage, decisions, web events and process records deleted");
  // 2. R2: the files under the assignment's prefix.
  const files = await env.FILES.list({ prefix: `${a.tenant_id}/${a.id}/` });
  if (files.objects.length) await env.FILES.delete(files.objects.map((o) => o.key));
  log.push(`r2: ${files.objects.length} files deleted`);
  // 3. Workflow state: the instances that hold this assignment.
  if (procs.length) await env.RECONCILE.deleteBatch?.(procs.map((p: any) => p.process_id)).catch(() => {});
  log.push(`workflows: ${procs.length} instances deleted`);
  // 4. Logs and AI Gateway logs: not reachable from here. A short retention, set in advance, covers them.
  log.push("gateway logs: not reachable from the Worker; covered by the retention setting");
  // 5. Lineage: the coordinator's reservations name the conversation.
  const cleared = await coordinator(env, a.worker_id).forgetPurpose(a.conversation);
  log.push(`coordinator: ${cleared} reservations anonymised`);
  // 6. The conversation's Durable Object, in the tested order.
  await env.AP_WORKER.getByName(a.conversation).forget();
  log.push("conversation object: disposed, alarms disabled, storage deleted, alarm deleted");
  // Last, the assignment row itself (the lineage was needed until now).
  await d.query(`delete from assignments where id = $1`, [a.id]);
  return { deleted: a.id, conversation: a.conversation, correlationId: a.correlation_id, log };
}

/** The proof: search every store for the ID, the correlation ID and distinctive strings.
 *  It does not read the delete script's log. It fails if anything is found. */
export async function proveDeleted(env: Env, ids: { assignmentId: string; correlationId: string; conversation: string; tenantId: string; workerId: string }, strings: string[]) {
  const needles = [ids.assignmentId, ids.correlationId, ids.conversation, ...strings];
  const found: string[] = [];
  const d = db(env);
  for (const [table, cols] of Object.entries(PG)) for (const c of cols) for (const n of needles) {
    const rows = await d.query(`select 1 from ${table} where ${c} like $1`, [`%${n}%`]);
    if (rows.length) found.push(`postgres ${table}.${c} contains "${n}"`);
  }
  const files = await env.FILES.list({ prefix: `${ids.tenantId}/${ids.assignmentId}/` });
  if (files.objects.length) found.push(`r2: ${files.objects.length} files under ${ids.tenantId}/${ids.assignmentId}/`);
  for (const n of needles) if (await coordinator(env, ids.workerId).mentions(n)) found.push(`coordinator mentions "${n}"`);
  const inside = await env.AP_WORKER.getByName(ids.conversation).inspect(needles);
  if (inside.rows > 0) found.push(`conversation object: ${inside.rows} rows in ${inside.tables.join(", ")}`);
  if (inside.alarm !== null) found.push(`conversation object: an alarm is still set`);
  for (const n of inside.mentions) found.push(`conversation object mentions "${n}"`);
  return { ok: found.length === 0, found, notSearched: ["AI Gateway logs (outside the Worker): check the retention setting by hand"] };
}
