// Lab 32 answer key: the AP worker on Pi Durable, one Durable Object per conversation.
import { DurableObject } from "cloudflare:workers";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, defineSignal, Harness } from "@earendil-works/pi-durable";
import { bool, obj, str } from "@earendil-works/pi-schema";
import { PiHarness } from "agents/harness/pi";
import { Lifecycle } from "agents/lifecycle";
import { recordedProvider } from "./recorded";

export const Approval = defineSignal({ name: "ap.approval", version: 1, schema: obj({ approved: bool(), by: str() }) });
const THREE_DAYS = 3 * 24 * 3600_000;

export class ApWorker extends DurableObject<Env> {
  // The registry and the model are created per object, never at module scope.
  registry = createRegistry();
  model = recordedProvider(this.env.MODEL ?? "haiku", this.ctx.id.name?.startsWith("golden-") ? "golden" : "ap",
    (u) => this.ctx.storage.sql.exec(`INSERT INTO usage VALUES (?, ?, ?)`, this.env.MODEL ?? "haiku", u.input, u.output));

  harness = new PiHarness({
    harness: ({ storage, context, onWake }) => {
      const models = createModels();
      models.setProvider(this.model.provider);
      this.installTools();
      return Harness.open(storage, { models, registry: this.registry, onWake, now: () => Date.now() + this.offset() }, context);
    },
    defaults: { model: this.model.getModel(), maxTurns: 8 },
  });
  lifecycle = Lifecycle.install(this).use(this.harness);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS clock (k INTEGER PRIMARY KEY, value INTEGER)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS usage (model TEXT, input INTEGER, output INTEGER)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS approvals (task_id TEXT PRIMARY KEY, invoice TEXT, amount TEXT)`);
  }

  private installed = false;
  private installTools() {
    if (this.installed) return;
    this.installed = true;
    const ledger = () => this.env.LEDGER.getByName("ledger");
    const sql = this.ctx.storage.sql;

    const lookup: any = {
      name: "lookup_invoice", description: "Read an invoice. Changes nothing.",
      parameters: obj({ invoice: str() }), replay: "safe",
      async execute({ invoice }: any) {
        return { output: [{ type: "text", text: `${invoice}: Acme Supplies, $1,250.00, PO-778 matched` }] };
      },
    };
    const requestApproval: any = {
      name: "request_approval", description: "Ask Ana Morales to approve a payment. Waits up to three days.",
      parameters: obj({ invoice: str(), amount: str() }), replay: "safe",
      async execute({ invoice, amount }: any, api: any, context: any) {
        const state = await api.readSignal(Approval, "answer", context);
        if (state?.kind === "value") {
          sql.exec(`DELETE FROM approvals WHERE task_id = ?`, String(api.taskId));
          return { output: [{ type: "text", text: `${state.value.approved ? "approved" : "rejected"} by ${state.value.by}` }] };
        }
        if (state?.kind === "expired") return { output: [{ type: "text", text: "rejected: no answer before the deadline" }] };
        sql.exec(`INSERT OR IGNORE INTO approvals VALUES (?, ?, ?)`, String(api.taskId), invoice, amount);
        return { kind: "sleep", signals: [Approval.key("answer")], until: api.now() + THREE_DAYS };
      },
    };
    const post: any = {
      name: "post_invoice", description: "Post an approved invoice for payment. Changes the ledger.",
      parameters: obj({ invoice: str() }),
      replay: "safe", // safe only because the key is saved with api.memo before the ledger call
      execute: async ({ invoice }: any, api: any, context: any) => {
        const key = await api.memo("post.key", crypto.randomUUID(), context);
        const res = await ledger().post(key, invoice);
        if (await ledger().takeCrash()) this.ctx.abort("crash after post (npm run crash)");
        return { output: [{ type: "text", text: `${invoice} ${res.posted ? "posted" : "already posted"}` }] };
      },
    };
    this.registry.install({
      name: "ap",
      sections: [{ key: "role", render: () => "You are Brightline's accounts-payable worker.", tag: false }],
      tools: [lookup, requestApproval, post],
    });
  }

  offset(): number {
    const r = this.ctx.storage.sql.exec(`SELECT value FROM clock WHERE k = 1`).toArray()[0] as any;
    return r ? Number(r.value) : 0;
  }
  async advance(ms: number) {
    this.ctx.storage.sql.exec(`INSERT INTO clock VALUES (1, ?) ON CONFLICT(k) DO UPDATE SET value = value + ?`, ms, ms);
    await (this.lifecycle as any).alarm();
    return { offset: this.offset() };
  }
  submit(text: string, operationId: string) { return this.harness.submit(text, { operationId }); }
  wait(operationId: string) { return this.harness.wait(operationId); }
  async status() {
    return {
      pending: await this.harness.pending(),
      approvals: this.ctx.storage.sql.exec(`SELECT task_id AS taskId, invoice, amount FROM approvals`).toArray(),
    };
  }
  answer(taskId: string, approved: boolean, by: string) {
    return this.harness.signal(Number(taskId) as any, Approval, "answer", { approved, by });
  }
  usage() { return this.ctx.storage.sql.exec(`SELECT model, sum(input) AS input, sum(output) AS output, count(*) AS calls FROM usage GROUP BY model`).toArray(); }
}
