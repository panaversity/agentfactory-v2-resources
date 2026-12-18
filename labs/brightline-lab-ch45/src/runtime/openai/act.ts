// Lab 40, Task 9: the second runtime does the work, not only the golden questions.
// Its tools come from the one registry (src/tools), every call passes the same guard as Pi (src/bricks/guard.ts),
// a post that needs approval stops as the SDK's own interruption, and the run's saved state goes into our record
// (runtime_runs), so the wait survives a restart and a resume after a crash posts once.
import { Agent, run, tool, RunState, Usage, type Model, type ModelRequest, type ModelResponse } from "@openai/agents";
import { apTools } from "../../tools";
import { guard, postAction } from "../../bricks/guard";
import { checkApproval, actionHash } from "../../bricks/approval";
import { record, type TrustedContext } from "../../contract";
import { coordinator } from "../../coordinator";
import { db } from "../../db";
import tape from "../../../fixtures/bricks/openai-act.json";
import type { ActResult } from "../port";

type Rule = { when: { afterTool?: string | null; resultStartsWith?: string }; reply: { tool?: { name: string; args: Record<string, string> }; text?: string } };
const textOf = (c: any): string => typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => x?.text ?? "").join("")
  : typeof c?.text === "string" ? c.text : "";

/** A Model that answers from openai-act.json. It reads the conversation (the last tool and its result), never a counter,
 *  so it gives the same answer after a restart. */
class ActModel implements Model {
  async getResponse(request: ModelRequest): Promise<ModelResponse> {
    const items: any[] = Array.isArray(request.input) ? request.input : [{ role: "user", content: request.input }];
    const user = textOf(items.find((i) => i.role === "user")?.content);
    const last = items[items.length - 1];
    const afterTool = last?.type === "function_call_result" ? String(last.name) : null;
    const result = afterTool ? textOf(last.output) : "";
    const invoice = /INV-[A-Z]?\d+/.exec(user)?.[0] ?? "";
    const rule = (tape.rules as Rule[]).find((r) => (r.when.afterTool === undefined || r.when.afterTool === afterTool)
      && (!r.when.resultStartsWith || result.startsWith(r.when.resultStartsWith)));
    if (!rule) throw new Error(`no recorded answer after ${afterTool}: "${result.slice(0, 60)}"`);
    const fill = (s: string) => s.replaceAll("{invoice}", invoice).replaceAll("{result}", result);
    const usage = new Usage({ requests: 1, inputTokens: tape.usage.input, outputTokens: tape.usage.output, totalTokens: tape.usage.input + tape.usage.output });
    if (rule.reply.tool) {
      const args = Object.fromEntries(Object.entries(rule.reply.tool.args).map(([k, v]) => [k, fill(v)]));
      return { usage, output: [{ type: "function_call", callId: `call-${rule.reply.tool.name}-${invoice}`, name: rule.reply.tool.name,
        arguments: JSON.stringify(args), status: "completed" } as any] };
    }
    return { usage, output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: fill(rule.reply.text ?? "") }] } as any] };
  }
  getStreamedResponse(): AsyncIterable<any> { throw new Error("streaming is not recorded"); }
}

/** The tools this runtime maps from the registry. request_approval is not one: this runtime asks through its own
 *  interruption, and checkApproval decides what counts as an approval, exactly as for Pi. */
const MAPPED = ["lookup_invoice", "match_po", "post_invoice"];

/** approvedHash: the hash of the one action an approval covers. A post is approved only if it is that action. */
type Run = { id: string; ctx: TrustedContext; approvedHash: string | null };

async function memoGet(env: Env, id: string): Promise<Record<string, string>> {
  const [row] = await db(env).query(`select memo from runtime_runs where id = $1`, [id]);
  return row ? (typeof row.memo === "string" ? JSON.parse(row.memo) : row.memo) : {};
}

function agentFor(env: Env, r: Run) {
  let resumedPost = false;
  // A Pi-shaped api for the registry's tools: memo saves a value in our record before the tool acts, so a resume reuses it.
  const api = {
    taskId: r.id,
    now: () => Date.now(),
    async memo(name: string, value: string) {
      const memo = await memoGet(env, r.id);
      if (memo[name] !== undefined) { if (name === "post.key") resumedPost = true; return memo[name]; }
      memo[name] = value;
      await db(env).query(`update runtime_runs set memo = $1, updated_at = current_timestamp where id = $2`, [JSON.stringify(memo), r.id]);
      return value;
    },
  };
  const registry = apTools({
    conversation: r.id, approvals: undefined as any, approvalSignal: undefined, secret: env.APPROVAL_SECRET, baseUrl: env.BASE_URL ?? "",
    ledger: () => env.LEDGER.getByName("ledger"), release: () => r.ctx.release ?? "",
    coordinator: () => coordinator(env, r.ctx.workerId),
    crash: () => { throw new Error("crash after post (npm run crash)"); }, // the lab's crash: the run stops here
  }).filter((t) => MAPPED.includes(t.name));
  const approved = async (name: string, args: any) =>
    name === "post_invoice" && r.approvedHash !== null && (await actionHash(postAction(r.ctx, args?.invoice))) === r.approvedHash;
  const tools = registry.map((t) => tool({
    name: t.name, description: t.description, parameters: t.parameters,
    // The contract decides whether a call needs approval, not a flag on the tool.
    errorFunction: null, // a crash stops the run; it is never handed to the model as a tool result
    needsApproval: async (_rc: unknown, args: any) => (await guard(env, r.ctx, t.name, args, await approved(t.name, args))).result === "needs_approval",
    async execute(args: any) {
      const d = await guard(env, r.ctx, t.name, args, await approved(t.name, args));   // every call, every time, even after an approval
      if (d.result !== "allow") return `Refused: ${d.reason}`;
      const out = await t.execute(args, api, {});
      if (out?.kind === "sleep") return "busy: another conversation is paying this supplier; try again later";
      const said = String(out?.output?.[0]?.text ?? "");
      if (t.name === "post_invoice" && (said === "posted" || (said === "already posted" && resumedPost)))
        await record(env, r.ctx, "paid", "paid", String(Number(postAction(r.ctx, args.invoice).amountUsd)));
      return said;
    },
  }));
  return new Agent({ name: "brightline-ap", instructions: "You are Brightline's accounts-payable worker.", model: new ActModel(), tools });
}

async function finish(env: Env, r: Run, agent: Agent<any, any>, result: any): Promise<ActResult> {
  const u = result.state.usage;
  const usage = [{ input: u.inputTokens, output: u.outputTokens }];
  if (result.interruptions?.length) {
    const call = result.interruptions[0];
    const invoice = JSON.parse(call.rawItem?.arguments ?? "{}").invoice ?? "";
    await db(env).query(`update runtime_runs set state = $1, status = 'waiting', invoice = $2, updated_at = current_timestamp where id = $3`,
      [result.state.toString(), invoice, r.id]);
    return { status: "waiting", approvalFor: postAction(r.ctx, invoice), reason: "needs approval through the approval page", usage };
  }
  const text = String(result.finalOutput ?? "");
  await db(env).query(`update runtime_runs set state = $1, status = 'done', updated_at = current_timestamp where id = $2`, [text, r.id]);
  return { status: "done", text, usage };
}

export async function act(env: Env, i: { conversation: string; message: string; ctx: TrustedContext }): Promise<ActResult> {
  const fresh = await db(env).query(`insert into runtime_runs (id, tenant_id, worker_id, runtime, state, status) values ($1, $2, $3, 'openai', '', 'running')
    on conflict (id) do nothing returning id`, [i.conversation, i.ctx.tenantId, i.ctx.workerId]);
  if (!fresh.length) return resume(env, { conversation: i.conversation, ctx: i.ctx });  // the same work twice is one run
  const r: Run = { id: i.conversation, ctx: i.ctx, approvedHash: null };
  const agent = agentFor(env, r);
  return finish(env, r, agent, await run(agent, i.message));
}

/** Resume a waiting run. Evidence is checked once; after that approved_by is in the record, so a resume after a crash
 *  needs no evidence and reuses the saved post key. A message is data: it never approves anything. */
export async function resume(env: Env, i: { conversation: string; ctx: TrustedContext; evidence?: unknown; now?: number }): Promise<ActResult> {
  const [row] = await db(env).query(`select * from runtime_runs where id = $1 and tenant_id = $2`, [i.conversation, i.ctx.tenantId]);
  if (!row) return { status: "done", text: "Decision: refuse. No such run for this company." };
  if (row.status === "done") return { status: "done", text: row.state };
  if (row.status !== "waiting") return { status: "done", text: "Decision: refuse. This run never reached a wait; start it again." };
  const action = postAction(i.ctx, row.invoice);
  const hash = await actionHash(action);
  if (!row.approved_by) {
    // The nonce and who approved which action are saved in one transaction: evidence is never used up without its approval recorded.
    const c = await checkApproval(env, { action, evidence: i.evidence, now: i.now ?? Date.now(), also: [{
      sql: `update runtime_runs set approved_by = $1, approved_hash = $2, updated_at = current_timestamp where id = $3`, params: [i.conversation, hash, i.conversation] }] });
    if (!c.approved) { await record(env, i.ctx, "resume:post_invoice", "still_waiting", c.reason); return { status: "waiting", approvalFor: action, reason: c.reason }; }
    await db(env).query(`update runtime_runs set approved_by = $1 where id = $2`, [c.reason, i.conversation]);   // the readable reason
  }
  const [saved] = await db(env).query(`select approved_hash from runtime_runs where id = $1`, [i.conversation]);
  const r: Run = { id: i.conversation, ctx: i.ctx, approvedHash: saved?.approved_hash ?? null };
  const agent = agentFor(env, r);
  const state = await RunState.fromString(agent, row.state);
  for (const call of state.getInterruptions()) state.approve(call);
  return finish(env, r, agent, await run(agent, state));
}
