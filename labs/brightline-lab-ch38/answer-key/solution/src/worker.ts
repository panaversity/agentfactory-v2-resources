// Lab 38: the Worker's routes and schedule. The AP conversation object lives in src/runtime/pi/ap-worker.ts.
import { verifyToken } from "./approvals";
import { POLICY } from "./policy";
import { db } from "./db";
import { coordinator } from "./coordinator";
import { claimStart, consumeEvent, hourlyCheck, localParts, previousMonth, processIdFor, processRecord, startOnce } from "./process";
import { claimReviewToken, publications } from "./recon";
import { queueHandler, releaseHeld, webEvents, webhook } from "./webhook";
import { CLIENTS } from "./contract";
import { cost, models, qwenTiers } from "./model";
import { accounting } from "./accounting";
import { authorize, BRIGHTLINE, record, type TrustedContext } from "./contract";
import { controlPlane, file, search, session, trace } from "./platform";
import { deleteAssignment, proveDeleted } from "./deletion";
import { recordExperience } from "./memory";
import { learningRoutes } from "./learning-routes";
import { handoffQueue } from "./bricks/handoff";
export { ApWorker } from "./runtime/pi/ap-worker";
export { Ledger } from "./ledger";
export { Records } from "./db";
export { Coordinator } from "./coordinator";
export { Reconcile } from "./reconcile";
export { Dreaming } from "./dreaming";
export { Evaluate } from "./evaluation";

/** The schedule: runs every hour; starts each client's reconciliation at 06:00 on the 1st, its own time. */
export async function scheduled(time: number, env: Env) {
  const started: string[] = [];
  for (const c of CLIENTS) {
    const l = localParts(new Date(time), c.timeZone);
    if (l.day !== 1 || l.hour !== 6) continue;
    const month = previousMonth(l.year, l.month);
    const processId = processIdFor(c.id, month);
    const r = await startOnce(env.RECONCILE, processId, { client: c.id, month, processId });
    await consumeEvent(env, { eventId: `${processId}:started`, processId, kind: "started",
      body: { client: c.id, month, authorizedBy: "schedule", instanceId: processId } });
    const first = r.created && await claimStart(env, processId);
    started.push(`${processId}${first ? "" : " (already running)"}`);
  }
  return started;
}

export default {
  async scheduled(ctrl: ScheduledController, env: Env, ctx: ExecutionContext) {
    await scheduled(ctrl.scheduledTime, env);
    const d = new Date(ctrl.scheduledTime);
    const thisMonth = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const problems = await hourlyCheck(env, [previousMonth(d.getUTCFullYear(), d.getUTCMonth() + 1), thisMonth]);
    if (problems.length) console.log("hourly check:\n" + problems.join("\n")); // a person reads this
  },
  // Lab 38: one Worker consumes two queues; each batch goes to its own handler.
  queue: (batch: MessageBatch<any>, env: Env) => batch.queue === "brightline-handoffs" ? handoffQueue(batch, env) : queueHandler(batch, env),
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const [, area, id, action] = url.pathname.split("/");
    if (area === "events") return webhook(req, env);   // the accounting system's web events: raw body, signed
    // ---- Lab 35: the platform's routes. Each takes the tenant from the signed-in session only.
    if (area === "platform") return controlPlane(req, env, url.pathname.split("/").slice(2));
    if (area === "learning") return learningRoutes(req, env, url.pathname.split("/").slice(2));   // Lab 36
    if (area === "files") return file(req, env, decodeURIComponent(url.pathname.slice("/files/".length)));
    if (area === "search") return search(req, env, url.searchParams.get("q") ?? "");
    if (area === "trace" && id) {
      const s = await session(req, env);
      if (!s) return Response.json({ error: "sign in first" }, { status: 401 });
      return Response.json(await trace(env, id, s.tenantId) ?? { error: "not found" });
    }
    if (area === "admin") {
      const s = await session(req, env);
      if (s?.role !== "admin") return Response.json({ error: "admins only" }, { status: 403 });
      const [a] = await db(env).query(`select * from assignments where id = $1`, [action ?? id]);
      if (id === "delete" && action) return Response.json(await deleteAssignment(env, action));
      if (id === "prove") {
        const ids = JSON.parse(url.searchParams.get("ids") ?? "{}");
        return Response.json(await proveDeleted(env, ids, (url.searchParams.get("strings") ?? "").split("|").filter(Boolean)));
      }
      // The by-hand check of one conversation's Durable Object: its tables, its alarm, and any of the strings.
      if (id === "inspect" && action) return Response.json(await env.AP_WORKER.getByName(action).inspect(
        (url.searchParams.get("strings") ?? "").split("|").filter(Boolean)));
      return Response.json({ error: "unknown", assignment: a ?? null }, { status: 400 });
    }
    if (area === "c" && id) {
      // A conversation bound to a client company answers only that company's signed-in users.
      const owner = await env.AP_WORKER.getByName(id).owner();
      if (owner) {
        const s = await session(req, env);
        if (!s || s.tenantId !== owner) {
          await record(env, { tenantId: s?.tenantId }, "route:conversation", "deny", `conversation ${id} is not ${s?.tenantId ?? "anyone signed in"}'s`);
          return Response.json({ error: "not found or not allowed" }, { status: 404 });
        }
      }
    }
    const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    try {
      if (area === "approve") {
        // The reviewer's name comes from the signed token, never from the request.
        const token = url.searchParams.get("token") ?? body.token;
        const conversation = JSON.parse(atob(String(token).split(".")[0].replace(/-/g, "+").replace(/_/g, "/"))).conversation;
        return Response.json(await env.AP_WORKER.getByName(conversation).approve(token, body.approved !== false, body.reason ?? ""));
      }
      if (area === "ledger") {
        const l = env.LEDGER.getByName("ledger");
        if (id === "crash") { await l.armCrash(url.searchParams.get("at") ?? "post"); return Response.json({ armed: url.searchParams.get("at") ?? "post" }); }
        return Response.json(await l.report());
      }
      if (area === "review") {
        // Claim the link once, then send the event to the Workflow. The checks happen in the Workflow.
        const token = url.searchParams.get("token") ?? body.token;
        const c = await claimReviewToken(env, token);
        if ("error" in c) return Response.json({ error: c.error }, { status: 409 });
        const inst = await env.RECONCILE.get(c.token.processId);
        await inst.sendEvent({ type: "report-review", payload: { token, approved: body.approved !== false, reason: body.reason ?? "" } });
        return Response.json({ result: "sent", message: "Thank you. Your review was sent." });
      }
      if (area === "process" && id) {
        const p = await processRecord(env, id);
        let workflow: any = null;
        try { workflow = await (await env.RECONCILE.get(id)).status(); } catch { workflow = null; }
        const [ev] = await db(env).query(`select body from process_events where event_id = $1`, [`${id}:review_requested`]);
        const reviewLink = ev ? (typeof ev.body === "string" ? JSON.parse(ev.body) : ev.body).link : null;
        return Response.json({ record: p, workflow, reviewLink, publications: await publications(env, id) });
      }
      if (area === "check") return Response.json(await hourlyCheck(env, (url.searchParams.get("months") ?? "2026-11").split(",")));
      if (area === "cron") return Response.json(await scheduled(Date.parse(url.searchParams.get("at") ?? new Date().toISOString()), env));
      if (area === "web-events") return Response.json(await webEvents(env));
      if (area === "coordinator") {
        const c = coordinator(env);
        if (id === "revoke") return Response.json(await c.revoke(body.reason ?? "revoked by a person", body.by ?? "learner"));
        if (id === "unrevoke") { await c.unrevoke(body.by ?? "learner"); return Response.json({ revoked: false, released: await releaseHeld(env) }); }
        return Response.json({ revoked: await c.isRevoked(), budget: await c.budget(), release: await c.activeRelease() });
      }
      if (area === "advance") {
        const ms = Number(url.searchParams.get("ms"));
        const ids = (url.searchParams.get("conversations") ?? "").split(",").filter(Boolean);
        for (const c of ids) await env.AP_WORKER.getByName(c).advance(ms);
        return Response.json({ advanced: ids, ms });
      }
      if (area === "c" && id) {
        const w = env.AP_WORKER.getByName(id); // one Durable Object per conversation
        if (action === "submit") return Response.json(await w.submit(body.text, body.operationId));
        if (action === "wait") return Response.json(await w.wait(body.operationId));
        if (action === "status") return Response.json(await w.status());
        if (action === "usage") return Response.json(await w.usage());
        if (action === "reminders") return Response.json(await w.reminders());
        if (action === "outbox") return Response.json(await w.outbox());
      }
      return new Response("not found", { status: 404 });
    } catch (e: any) {
      return Response.json({ error: String(e?.message ?? e) }, { status: 500 });
    }
  },
};
