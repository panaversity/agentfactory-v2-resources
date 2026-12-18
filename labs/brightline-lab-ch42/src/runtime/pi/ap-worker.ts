// Lab 40: Brightline's AP worker on Pi Durable, one Durable Object per conversation. Moved here from src/worker.ts
// in Task 3: this folder is the only place that imports a runtime's packages (scripts/check-architecture.sh).
import { DurableObject } from "cloudflare:workers";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, Harness } from "@earendil-works/pi-durable";
import { PiHarness } from "agents/harness/pi";
import { Lifecycle } from "agents/lifecycle";
import { recordedProvider } from "./recorded";
import { apTools } from "../../tools";
import { ApprovalTable, verifyToken } from "../../approvals";
import { Approval } from "./signals";
import { POLICY } from "../../policy";
import { db } from "../../db";
import { TestClock } from "../../test-clock";
import { coordinator } from "../../coordinator";
import { reconTools } from "../../tools/recon-tools";
import { consumeEvent, hourlyCheck, localParts, previousMonth, processIdFor, processRecord, startOnce } from "../../process";
import { claimReviewToken, publications } from "../../recon";
import { queueHandler, releaseHeld, webEvents, webhook } from "../../webhook";
import { CLIENTS } from "../../contract";
import { cost, models, qwenTiers } from "../../model";
import { accounting } from "../../accounting";
import { guard } from "../../bricks/guard";
import { authorize, BRIGHTLINE, record, type TrustedContext } from "../../contract";
import { controlPlane, file, search, session, trace } from "../../platform";
import { deleteAssignment, proveDeleted } from "../../deletion";
import { recordExperience } from "../../memory";
import { learningRoutes } from "../../learning-routes";
import { z } from "zod";
import { unsafe } from "@earendil-works/pi-schema";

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
      approvalSignal: Approval,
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
        ? "You are Brightline's accounts-payable worker for Lahore Foods. Watch supplier bills and the payment run."
        : "You are Brightline's accounts-payable worker." }],
      // Lab 40: each tool is defined once, with a Zod schema; Pi reads it as JSON Schema.
      tools: tools.map((tool) => this.guard({ ...tool, parameters: unsafe(z.toJSONSchema(tool.parameters) as any) })),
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
      // Lab 40, Task 9: the same guard brick the OpenAI adapter uses (src/bricks/guard.ts).
      const approved = isPost && this.approvals.list().some((a: any) => a.invoice === args.invoice && a.status === "approved");
      const d = await guard(this.env, ctx, tool.name, args, approved);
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

