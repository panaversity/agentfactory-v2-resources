// Lab 33 answer key: Brightline's AP worker on Pi Durable, one Durable Object per conversation.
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

export { Ledger } from "./ledger";
export { Records } from "./db";

export class ApWorker extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  approvals = new ApprovalTable(this.ctx.storage.sql);

  // Created per object, never at module scope (CLAUDE.md).
  registry = createRegistry();
  model = recordedProvider(this.env.MODEL ?? "haiku", this.ctx.id.name?.startsWith("golden-") ? "golden" : "ap",
    (u, m) => this.sql.exec(`INSERT INTO usage VALUES (?, ?, ?, ?)`, m, u.input, u.output, Date.now()));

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
  }

  // ---- the test clock (npm run advance): the lab's TestClock, passed to Pi as `now`
  clock = new TestClock(this.ctx.storage.sql);
  private now() { return this.clock.now(); }
  advance(ms: number) { return this.clock.advance(ms, { lifecycle: this.lifecycle as any, harness: this.harness }); }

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
    });
    this.registry.install({
      name: "ap",
      sections: [{ key: "role", render: () => "You are Brightline's accounts-payable worker.", tag: false }],
      tools,
    });
  }

  /** Step 5: a conversation keeps the release it started on. */
  private async pinRelease() {
    if (this.meta("release")) return;
    const [w] = await db(this.env).query(`select current_release from workers where id = $1`, ["brightline-ap"]);
    this.setMeta("release", w?.current_release ?? "unknown");
  }

  async submit(text: string, operationId: string) {
    await this.pinRelease();
    return this.harness.submit(text, { operationId });
  }
  wait(operationId: string) { return this.harness.wait(operationId); }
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

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const [, area, id, action] = url.pathname.split("/");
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
        if (id === "crash") { await l.armCrash(); return Response.json({ armed: true }); }
        return Response.json(await l.report());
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
      }
      return new Response("not found", { status: 404 });
    } catch (e: any) {
      return Response.json({ error: String(e?.message ?? e) }, { status: 500 });
    }
  },
};
