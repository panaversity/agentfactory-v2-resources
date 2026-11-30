// Lab 36 answer key: the learning loop's routes. Every route needs a signed-in user of the worker's own tenant.
import { db } from "./db";
import { session } from "./platform";
import { coordinator } from "./coordinator";
import { approve, checkCanary, ensureBaseline, rollback, startCanary, revoke } from "./evolution";
import { runRecorded } from "./replay";
import { autonomyReport } from "./autonomy";
import { loadMonth, searchMemories } from "./memory";
import { learningContext, thisMonth } from "./learning";
import { MONTH } from "./learning-fixtures";

export async function learningRoutes(req: Request, env: Env, parts: string[]): Promise<Response> {
  const s = await session(req, env);
  if (!s) return Response.json({ error: "sign in first" }, { status: 401 });
  const [workerId, what, id] = parts;
  const [w] = await db(env).query(`select tenant_id from platform_workers where id = $1`, [workerId ?? ""]);
  if (!w || w.tenant_id !== s.tenantId) return Response.json({ error: "not found or not allowed" }, { status: 404 });
  const url = new URL(req.url);
  const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const ok = (x: unknown) => Response.json(x);
  try {
    if (what === "load-month") { await ensureBaseline(env, workerId); const { ctx } = await learningContext(env, workerId); return ok(await loadMonth(env, { ...ctx, workerId }, MONTH)); }
    if (what === "dream") {
      const runId = body.runId ?? `dream-${workerId}-${Date.now().toString(36)}`;
      await env.DREAMING.create({ id: runId, params: { workerId, runId, model: body.model } });
      return ok({ runId });
    }
    if (what === "run-status" && id) {
      const inst = await (id.startsWith("eval-") ? env.EVALUATE : env.DREAMING).get(id);
      return ok(await inst.status());
    }
    if (what === "candidates" && !id) return ok(await db(env).query(`select id, kind, author_model, state, hash from candidates where worker_id = $1 order by id`, [workerId]));
    if (what === "candidates" && id) {
      const [c] = await db(env).query(`select * from candidates where id = $1 and worker_id = $2`, [id, workerId]);
      const reports = await db(env).query(`select * from eval_reports where candidate_id = $1`, [id]);
      const moves = await db(env).query(`select * from candidate_moves where candidate_id = $1 order by at`, [id]);
      return ok({ candidate: c ?? null, reports, moves });
    }
    if (what === "approve" && id) return ok(await approve(env, id, s.user));
    if (what === "reject" && id) { const { move } = await import("./evolution"); return ok(await move(env, id, "rejected", `person:${s.user}`, body.reason ?? "rejected by a person")); }
    if (what === "revoke" && id) { await revoke(env, id, s.user, body.reason ?? "revoked"); return ok({ revoked: id }); }
    if (what === "canary" && id) return ok(await startCanary(env, id));
    if (what === "run") return ok(await runRecorded(env, workerId, { runId: body.runId ?? `r${Date.now().toString(36)}`, n: body.n, offset: body.offset, source: body.source ?? "canary" }));
    if (what === "check-canary") return ok(await checkCanary(env, workerId));
    if (what === "rollback") return ok(await rollback(env, workerId, s.user));
    if (what === "release") return ok({ active: await coordinator(env, workerId).activeRelease(), canary: JSON.parse((await coordinator(env, workerId).flag("canary")) ?? "null") });
    if (what === "report") return ok(await autonomyReport(env, workerId, { month: url.searchParams.get("month") ?? undefined,
      release: url.searchParams.get("release") ?? undefined, source: url.searchParams.get("source") ?? undefined }));
    if (what === "search") {
      const { ctx } = await learningContext(env, workerId);
      return ok(await searchMemories(env, ctx, url.searchParams.get("q") ?? ""));
    }
    if (what === "budget") { const { budgetUsd } = await learningContext(env, workerId); return ok(await coordinator(env, workerId).learningBudget(thisMonth(), budgetUsd)); }
    if (what === "inject") return ok(await coordinator(env, workerId).inject(body.fault ?? url.searchParams.get("fault") ?? "canary-error"));
    if (what === "notifications") return ok(await db(env).query(`select to_user, text, at from notifications where to_user = $1 order by at`, [s.user]));
    return Response.json({ error: "unknown" }, { status: 404 });
  } catch (e) {
    return Response.json({ error: String((e as Error).message ?? e) }, { status: 409 });
  }
}
