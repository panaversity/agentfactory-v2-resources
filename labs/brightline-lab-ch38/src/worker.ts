// Lab 34 answer key: Brightline's AP worker on Pi Durable, one Durable Object per conversation.
// Lab 34 adds: delegation to a Workflow, an outbox, web events, the schedule, the coordinator and reminders.
import { DurableObject } from "cloudflare:workers";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, Harness } from "@earendil-works/pi-durable";
import { PiHarness } from "agents/harness/pi";
import { Lifecycle } from "agents/lifecycle";
import { recordedProvider } from "./recorded";
import { apTools } from "./tools";
import { Approval, ApprovalTable, verifyToken } from "./approvals";
import { POLICY } from "./policy";
import { db } from "./db";
import { TestClock } from "./test-clock";
import { coordinator } from "./coordinator";
import { reconTools } from "./tools/recon-tools";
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

export { Ledger } from "./ledger";
export { Records } from "./db";
export { Coordinator } from "./coordinator";
export { Reconcile } from "./reconcile";
export { Dreaming } from "./dreaming";
export { Evaluate } from "./evaluation";

export class ApWorker extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  approvals = new ApprovalTable(this.ctx.storage.sql);

  // Created per object, never at module scope (CLAUDE.md).
  registry = createRegistry();
  // Lab 34: every model call reserves from the worker's coordinator first, and settles after.
  private reservation: string | null = null;
  private priceOf(u: { input: number; output: number }) {
    return cost({ inputM: u.input / 1e6, outputM: u.output / 1e6 }, this.env.MODEL === "economy" ? qwenTiers.short : models.haiku.peak);
  }
  model = recordedProvider(this.env.MODEL ?? "haiku", this.ctx.id.name?.startsWith("golden-") ? "golden" : "ap",
    (u, m) => {
      this.sql.exec(`INSERT INTO usage VALUES (?, ?, ?, ?)`, m, u.input, u.output, Date.now());
      this.logUsage("conversation", m, u);
      if (this.reservation) { const id = this.reservation; this.reservation = null; coordinator(this.env, this.trusted().workerId).settle(id, this.priceOf(u)).catch(() => {}); }
    },
    async () => {
      const estimate = this.priceOf({ input: 20_000, output: 1_000 }); // the most one call may use
      const r = await coordinator(this.env, this.trusted().workerId).reserve(estimate, `model call in ${this.ctx.id.name}`);
      if (!r.ok) return "Stopped: the worker's model budget for this month is used up. A person must raise it.";
      this.reservation = r.id;
      return null;
    });

  harness = new PiHarness({
    harness: ({ storage, context, onWake }) => {
      const models = createModels();
      models.setProvider(this.model.provider);
      this.install();
      return Harness.open(storage, { models, registry: this.registry, onWake, now: () => this.now() }, context);
    },
    defaults: { model: this.model.getModel(), maxTurns: POLICY.maxTurns },
  });
  lifecycle = Lifecycle.install(this).use(this.harness);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS usage (model TEXT, input INTEGER, output INTEGER, at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS assignments (process_id TEXT PRIMARY KEY, client TEXT, month TEXT, status TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS outbox (event_id TEXT PRIMARY KEY, process_id TEXT, kind TEXT, body TEXT, sent INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, due INTEGER, about TEXT, fired INTEGER)`);
  }

  // ---- the test clock (npm run advance): the lab's TestClock, passed to Pi as `now`
  clock = new TestClock(this.ctx.storage.sql);
  private now() { return this.clock.now(); }
  async advance(ms: number) {
    const r = await this.clock.advance(ms, { lifecycle: this.lifecycle as any, harness: this.harness });
    await this.runDueReminders(); // the test clock moved: run what is now due, as the job would
    return r;
  }

  private meta(k: string) { return (this.sql.exec(`SELECT v FROM meta WHERE k = ?`, k).toArray()[0] as any)?.v as string | undefined; }
  private setMeta(k: string, v: string) { this.sql.exec(`INSERT OR REPLACE INTO meta VALUES (?, ?)`, k, v); }

  private installed = false;
  private install() {
    if (this.installed) return;
    this.installed = true;
    const tools = apTools({
      conversation: this.ctx.id.name ?? "",
      approvals: this.approvals,
      ledger: () => this.env.LEDGER.getByName("ledger"),
      release: () => this.meta("release") ?? "",
      secret: this.env.APPROVAL_SECRET,
      baseUrl: this.env.BASE_URL ?? "http://localhost:8787",
      crash: () => this.ctx.abort("crash after post (npm run crash)"),
      coordinator: () => coordinator(this.env, this.trusted().workerId),
    });
    tools.push(...reconTools({
      env: this.env,
      conversation: this.ctx.id.name ?? "",
      assign: (p, c, m) => this.assign(p, c, m),
      flushOutbox: () => this.flushOutbox(),
      crashAt: async (point) => { if (await this.env.LEDGER.getByName("ledger").takeCrash(point)) this.ctx.abort(`crash ${point} (npm run crash -- ${point})`); },
      remind: (days, invoice, id) => this.remind(days, invoice, id),
      coordinator: () => coordinator(this.env, this.trusted().workerId),
      trusted: () => this.trusted(),
    }));
    this.registry.install({
      name: "ap",
      sections: [{ key: "role", tag: false, render: () => this.trusted().tenantId === "lahore-foods"
        ? "You are Brightline's accounts-payable worker for Lahore Foods. Watch supplier bills and the payment run. Never pay a supplier, change the payment run or reply to a supplier without asking Farah Malik, our finance lead, first."
        : "You are Brightline's accounts-payable worker." }],
      tools: tools.map((tool) => this.guard(tool)),
    });
  }

  // ---- Lab 35: the trusted context, set once from the assignment record (never from a tool's arguments)
  bind(ctx: TrustedContext) {
    if (!this.meta("ctx")) this.setMeta("ctx", JSON.stringify(ctx));  // a conversation keeps its first binding
    return this.trusted();
  }
  trusted(): TrustedContext { const c = this.meta("ctx"); return c ? JSON.parse(c) : BRIGHTLINE; }
  owner(): string | null { const c = this.meta("ctx"); return c ? JSON.parse(c).tenantId : null; }

  /** Step 4: authorize before every tool runs. A refusal is a tool result in plain words. */
  private guard(tool: any) {
    return { ...tool, execute: async (args: any, api: any, context: any) => {
      const ctx = this.trusted();
      const inv = args?.invoice ? accounting.invoice(args.invoice) : undefined;
      const isPost = tool.name === "post_invoice";
      const action = { kind: "tool" as const, name: tool.name, tenantId: args?.client ?? inv?.tenant,
        amountUsd: (isPost || tool.name === "request_approval") && inv ? Number(inv.amount) : undefined,
        approved: isPost ? this.approvals.list().some((a: any) => a.invoice === args.invoice && a.status === "approved") : undefined };
      const d = await authorize(this.env, action, ctx);
      if (d.result !== "allow") return { output: [{ type: "text", text: `Refused: ${d.reason}` }] };
      if (tool.name === "start_reconciliation") {
        const p = await authorize(this.env, { kind: "process", name: "reconcile-month@2", tenantId: args.client }, ctx);
        if (p.result !== "allow") return { output: [{ type: "text", text: `Refused: ${p.reason}` }] };
      }
      const out = await tool.execute(args, api, context);
      const said = out?.output?.[0]?.text ?? "";
      if (isPost && said === "posted" && inv) await record(this.env, ctx, "paid", "paid", String(Number(inv.amount)));
      return out;
    } };
  }

  /** Every model call: a usage row with the three IDs and the correlation ID. */
  private usageWrites: Promise<unknown> = Promise.resolve();
  private logUsage(activity: string, model: string, u: { input: number; output: number }) {
    const c = this.trusted();
    this.usageWrites = this.usageWrites.then(() => db(this.env).query(`insert into usage (id, tenant_id, worker_id, assignment_id,
      correlation_id, activity, model, input_tokens, output_tokens, cost_usd) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [crypto.randomUUID(), c.tenantId, c.workerId, c.assignmentId ?? null, c.correlationId ?? null, activity, model,
       u.input, u.output, this.priceOf(u).toFixed(6)])).catch(() => {});
  }

  /** Step 8: delete this conversation's object, in the tested order. */
  async forget() {
    await (this.lifecycle as any).dispose();
    await (this.lifecycle as any).disableAlarms();
    await this.ctx.storage.deleteAll();
    await this.ctx.storage.deleteAlarm();
    return { forgotten: true };
  }
  /** For the proof: rows in every table, the alarm, and any mention of the given strings. */
  async inspect(needles: string[] = []) {
    const tables = (this.sql.exec(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'`).toArray() as any[]).map((r) => r.name);
    let rows = 0; const withRows: string[] = []; const mentions = new Set<string>();
    for (const name of tables) {
      const all = this.sql.exec(`SELECT * FROM "${name}"`).toArray();
      if (all.length) { rows += all.length; withRows.push(name); }
      const text = JSON.stringify(all);
      for (const n of needles) if (text.includes(n)) mentions.add(n);
    }
    const kv = await this.ctx.storage.list({ limit: 10 });
    if (kv.size) { rows += kv.size; withRows.push("key-value"); }
    return { rows, tables: withRows, alarm: await this.ctx.storage.getAlarm(), mentions: [...mentions] };
  }

  // ---- Step 4: the assignment and its outbox event, written in one transaction
  private assign(processId: string, client: string, month: string) {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(`INSERT OR IGNORE INTO assignments VALUES (?, ?, ?, 'delegated')`, processId, client, month);
      this.sql.exec(`INSERT OR IGNORE INTO outbox VALUES (?, ?, 'started', ?, 0)`, `${processId}:started`, processId,
        JSON.stringify({ client, month, conversation: this.ctx.id.name, authorizedBy: "ap-worker", instanceId: processId,
          workerId: this.trusted().workerId, correlationId: this.trusted().correlationId }));
    });
  }
  /** Send every unsent outbox row to Postgres. Safe to run again: the consumer drops repeats. */
  async flushOutbox() {
    const rows = this.sql.exec(`SELECT event_id, process_id, kind, body FROM outbox WHERE sent = 0`).toArray() as any[];
    for (const r of rows) {
      await consumeEvent(this.env, { eventId: r.event_id, processId: r.process_id, kind: r.kind, body: JSON.parse(r.body) });
      this.sql.exec(`UPDATE outbox SET sent = 1 WHERE event_id = ?`, r.event_id);
    }
    return { sent: rows.length };
  }
  outbox() { return this.sql.exec(`SELECT event_id AS eventId, kind, sent FROM outbox`).toArray(); }
  assignments() { return this.sql.exec(`SELECT * FROM assignments`).toArray(); }

  // ---- Task 8: a conversation's own timers go through Lifecycle's jobs, never setAlarm
  private async remind(inDays: number, invoice: string, id: string) {
    const ms = inDays * 86_400_000;
    this.sql.exec(`INSERT OR IGNORE INTO reminders VALUES (?, ?, ?, 0)`, id, this.now() + ms, invoice);
    await (this.lifecycle as any).jobs.push({ id: `remind-${id}`, fn: "remind", time: Date.now() + ms });
    return `in ${inDays} days, if ${invoice} is still not paid`;
  }
  async onJob({ job }: any) {           // Lifecycle calls this when a job is due
    if (job?.fn === "remind") await this.runDueReminders();
  }
  private async runDueReminders() {
    const due = this.sql.exec(`SELECT id, about FROM reminders WHERE fired = 0 AND due <= ?`, this.now()).toArray() as any[];
    for (const r of due) {
      this.sql.exec(`UPDATE reminders SET fired = 1 WHERE id = ?`, r.id);
      if (await this.env.LEDGER.getByName("ledger").isPosted(r.about)) continue; // paid: nothing to say
      await this.harness.submit(`Reminder: ${r.about} is still not paid. Ana has not answered.`, { operationId: `reminder-${r.id}` });
    }
  }
  reminders() { return this.sql.exec(`SELECT id, about, fired FROM reminders`).toArray(); }

  /** Step 5: a conversation keeps the release it started on. */
  private async pinRelease() {
    if (this.meta("release")) return;
    const bound = this.trusted().release;                      // Lab 36: chosen when the assignment was made
    if (bound) { this.setMeta("release", bound); return; }
    const [w] = await db(this.env).query(`select current_release from workers where id = $1`, ["brightline-ap"]);
    this.setMeta("release", w?.current_release ?? "unknown");
  }

  async submit(text: string, operationId: string) {
    await this.pinRelease();
    return this.harness.submit(text, { operationId });
  }
  async wait(operationId: string) {
    const r = await this.harness.wait(operationId);
    await this.usageWrites;              // the usage rows are in Postgres before we answer
    await this.recordExperience(operationId, r);
    return r;
  }
  /** Lab 36, Step 1: one experience record when an assignment's work ends, keyed by the assignment ID. */
  private async recordExperience(operationId: string, r: any) {
    const ctx = this.trusted();
    if (!ctx.assignmentId || ctx.assignmentId !== operationId) return;
    const [a] = await db(this.env).query(`select subject from assignments where id = $1`, [ctx.assignmentId]);
    const inv = a ? accounting.invoice(a.subject) : undefined;
    const text = String(r?.text ?? "");
    const calls = this.sql.exec(`SELECT sum(input) AS i, sum(output) AS o FROM usage`).one() as any;
    await recordExperience(this.env, ctx, {
      assignmentId: ctx.assignmentId, correlationId: ctx.correlationId, month: new Date().toISOString().slice(0, 7),
      release: this.meta("release") ?? "unknown", model: this.env.MODEL === "economy" ? "qwen3.7-flash" : "claude-haiku-5-5",
      invoice: a?.subject ?? "", po: inv?.po, supplier: inv?.supplier, layout: "standard",
      outcome: /posted/i.test(text) ? "accepted" : "failed", corrections: [],
      mandatoryApproval: Number(inv?.amount ?? 0) > 500, reviewMinutes: 0,
      costUsd: this.priceOf({ input: Number(calls.i ?? 0), output: Number(calls.o ?? 0) }), source: "work",
    });
  }
  async status() {
    return { release: this.meta("release"), pending: await this.harness.pending(), approvals: this.approvals.list() };
  }
  usage() {
    return this.sql.exec(`SELECT model, count(*) AS calls, sum(input) AS input, sum(output) AS output FROM usage GROUP BY model`).toArray();
  }

  /** Step 6: the approval endpoint's work, inside the conversation's object. */
  async approve(token: string, approved: boolean, reason: string) {
    const t = await verifyToken(token, this.env.APPROVAL_SECRET, this.now()); // signature + expiry
    if (!t || t.conversation !== this.ctx.id.name) return { error: "invalid or expired link" };
    if (t.reviewer !== POLICY.reviewer) return { error: "not the named reviewer" };
    if (!this.approvals.claim(t.tokenId)) return { error: "link already used" };
    const res = await this.harness.signal(Number(t.taskId) as any, Approval, "answer", { approved, by: t.reviewer, reason });
    const kind = typeof res === "string" ? res : (res as any)?.kind ?? JSON.stringify(res);
    const words: Record<string, string> = {
      delivered: approved ? "Thank you, the invoice will be posted." : "Thank you, the invoice will not be posted.",
      duplicate: "This approval was already answered.",
      closed: "This invoice is no longer waiting.",
      not_found: "This invoice is no longer waiting.",
      invalid: "This answer could not be read.",
    };
    return { result: kind, message: words[kind] ?? kind };
  }
}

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
  queue: queueHandler,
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
