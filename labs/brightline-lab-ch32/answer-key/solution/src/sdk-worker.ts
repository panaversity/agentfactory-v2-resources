// Lab 32 answer key, Task 3: the same worker on the OpenAI Agents SDK, with no durability added.
import { DurableObject } from "cloudflare:workers";
import { Agent, run, tool, RunState } from "@openai/agents";
import { RecordedSdkModel } from "./recorded-sdk";
import { z } from "zod";

export class SdkWorker extends DurableObject<Env> {
  /** A new key on every run: after a crash, a rerun would post again. */
  protected keyFor(_invoice: string): string { return crypto.randomUUID(); }
  protected agent() {
    const ledger = this.env.LEDGER.getByName("ledger");
    const ctx = this.ctx;
    return new Agent({
      name: "ap", instructions: "You are Brightline's accounts-payable worker.", model: new RecordedSdkModel(),
      tools: [
        tool({ name: "lookup_invoice", description: "Read an invoice. Changes nothing.", parameters: z.object({ invoice: z.string() }),
          execute: async ({ invoice }) => `${invoice}: Acme Supplies, $1,250.00, PO-778 matched` }),
        tool({ name: "post_invoice", description: "Post an approved invoice. Changes the ledger.", parameters: z.object({ invoice: z.string() }),
          needsApproval: true,
          execute: async ({ invoice }) => {
            const res = await ledger.post(this.keyFor(invoice), invoice);
            if (await ledger.takeCrash()) ctx.abort("crash after post (npm run crash)");
            return `${invoice} ${res.posted ? "posted" : "already posted"}`;
          } }),
      ],
    });
  }
  async submit(text: string) {
    const result = await run(this.agent(), text);
    if (result.interruptions?.length) {
      await this.ctx.storage.put("state", result.state.toString()); // saved only at the pause
      return { status: "waiting_for_approval" };
    }
    return { status: "done", text: String(result.finalOutput) };
  }
  async answer(approved: boolean, by: string) {
    const saved = await this.ctx.storage.get<string>("state");
    if (!saved) return { status: "nothing_waiting" };
    const state = await RunState.fromString(this.agent(), saved);
    for (const i of state.getInterruptions()) approved ? state.approve(i) : state.reject(i);
    const result = await run(this.agent(), state);
    await this.ctx.storage.delete("state");
    await this.ctx.storage.put("result", String(result.finalOutput));
    return { status: "done", text: String(result.finalOutput), by };
  }
  async status() {
    return { waiting: (await this.ctx.storage.get("state")) !== undefined, result: (await this.ctx.storage.get<string>("result")) ?? null };
  }
}
