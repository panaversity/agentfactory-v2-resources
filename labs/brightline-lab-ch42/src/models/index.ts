// Lab 39: the model port (39.2). The ONLY code that talks to a model provider.
// It holds the catalog, qualification per duty, the route per duty, the customer's provider policy, and the outbound request log.
// Choosing a model: policy first, capability second, cost last (39.4).
import { db } from "../db";
import { send, type Message, type Provider } from "../standins/providers";
export type { Message };
import { vaultKey } from "../ambient/identity";
import cases from "../../fixtures/models/cases.json";
import heldOut from "../../fixtures/models/held-out/cases.json";
import haiku from "../../fixtures/models/runs/claude-haiku-5-5.json";
import deepseek from "../../fixtures/models/runs/deepseek-flash.json";
import qwen from "../../fixtures/models/runs/qwen3.7-flash.json";

export type Entry = { model: string; provider: Provider; price: { input: number; output: number; readOn: string };
  capabilities: { structuredOutput: boolean; toolCalls: boolean; contextLimit: number } };
type Run = { ok: boolean; invented: boolean; accepted: boolean; reviewMinutes: number; inputTokens: number; outputTokens: number };
type Case = { id: string; what: string; risk: "high" | "normal" };

const RUNS: Record<string, Record<string, Run[]>> = { "claude-haiku-5-5": haiku.runs, "deepseek-flash": deepseek.runs, "qwen3.7-flash": qwen.runs };
const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);

let calls = 0;
export const modelCalls = () => calls;

// ---- 1. The catalog
export async function catalog(env: Env): Promise<Entry[]> {
  return (await db(env).query(`select * from port_catalog order by model`)).map((r: any) => ({
    model: r.model, provider: r.provider, price: { input: Number(r.price_in), output: Number(r.price_out), readOn: r.price_read_on },
    capabilities: { structuredOutput: !!Number(r.structured_output), toolCalls: !!Number(r.tool_calls), contextLimit: Number(r.context_limit) },
  }));
}
export const entry = async (env: Env, model: string) => (await catalog(env)).find((e) => e.model === model) ?? null;
export const callCost = (e: Entry, input: number, output: number) => (input * e.price.input + output * e.price.output) / 1e6;

// ---- The customer's policy
export async function setPolicy(env: Env, orgId: string, p: { prohibited: string[]; by: string }) {
  await db(env).query(`insert into port_policies (org_id, prohibited, set_by) values ($1, $2, $3)
    on conflict (org_id) do update set prohibited = excluded.prohibited, set_by = excluded.set_by`, [orgId, JSON.stringify(p.prohibited), p.by]);
}
export async function prohibited(env: Env, orgId: string): Promise<string[]> {
  const [r] = await db(env).query(`select prohibited from port_policies where org_id = $1`, [orgId]);
  return r ? parse(r.prohibited) : [];
}

// ---- 2. Qualification per duty, on the duty's cases: high-risk cases run k times and must pass every time (pass^k)
/** Evidence is complete only if every case has its runs: k for a high-risk case, at least one otherwise, each one graded.
 *  A score built from whatever runs happen to exist would let a missing case quietly raise the pass rate. */
export function evidenceGaps(runs: Record<string, Partial<Run>[]>, all: Case[], k: number): string[] {
  const gaps: string[] = [];
  for (const c of all) {
    const r = runs[c.id] ?? [];
    if (!r.length) gaps.push(`${c.id}: no runs`);
    else if (c.risk === "high" && r.length < k) gaps.push(`${c.id}: ${r.length} of ${k} runs on a high-risk case`);
    if (r.some((x) => typeof x.ok !== "boolean" || typeof x.accepted !== "boolean" || typeof x.invented !== "boolean"
        || typeof x.reviewMinutes !== "number" || typeof x.inputTokens !== "number" || typeof x.outputTokens !== "number"))
      gaps.push(`${c.id}: a run is not fully graded`);
  }
  for (const id of Object.keys(runs)) if (!all.some((c) => c.id === id)) gaps.push(`${id}: runs for a case that is not in the set`);
  return gaps;
}

export function score(model: string) {
  const all = [...(cases.cases as Case[]), ...(heldOut.cases as Case[])];
  const runs = RUNS[model];
  if (!runs) return null;
  const gaps = evidenceGaps(runs, all, cases.k);
  const flat = all.flatMap((c) => runs[c.id] ?? []);
  const high = all.filter((c) => c.risk === "high");
  return {
    passRate: flat.filter((r) => r.ok).length / flat.length,
    passK: high.filter((c) => (runs[c.id] ?? []).length >= cases.k && runs[c.id].every((r) => r.ok)).length / high.length,
    invented: flat.some((r) => r.invented),
    heldOut: (heldOut.cases as Case[]).filter((c) => runs[c.id]?.length).length,
    gaps,
    runs: flat,
  };
}

/** The floors, in one place: qualification, the league's promotion and a route change all use this, so no path
 *  can accept evidence another path would refuse. Null means every floor is met. */
export function floorReason(s: { gaps: string[]; invented: boolean; passK: number; passRate: number }): string | null {
  return s.gaps.length ? `incomplete evidence: ${s.gaps.join("; ")}` : s.invented ? "an invented amount, date or payee"
    : s.passK < 1 ? `pass^${cases.k} on high-risk cases is ${s.passK.toFixed(2)}, not 1`
    : s.passRate < 0.9 ? `pass rate ${s.passRate.toFixed(2)} is below 0.90` : null;
}

export async function qualify(env: Env, q: { orgId: string; dutyId: string; model: string }) {
  const s = score(q.model);
  if (!s || !(await entry(env, q.model))) return { qualified: false, reason: `${q.model} is not in the catalog or has no recorded runs` };
  const reason = floorReason(s);
  await db(env).query(`insert into port_qualifications (org_id, duty_id, model, qualified, pass_rate, pass_k, reason) values ($1, $2, $3, $4, $5, $6, $7)
    on conflict (org_id, duty_id, model) do update set qualified = excluded.qualified, pass_rate = excluded.pass_rate, pass_k = excluded.pass_k, reason = excluded.reason`,
    [q.orgId, q.dutyId, q.model, reason ? 0 : 1, s.passRate.toFixed(4), s.passK.toFixed(4), reason]);
  return { qualified: !reason, passRate: s.passRate, passK: s.passK, reason: reason ?? undefined };
}
async function isQualified(env: Env, orgId: string, dutyId: string, model: string) {
  return (await db(env).query(`select 1 from port_qualifications where org_id = $1 and duty_id = $2 and model = $3 and qualified = 1`, [orgId, dutyId, model])).length > 0;
}

// ---- 3. The route per duty
export async function setRoute(env: Env, r: { orgId: string; dutyId: string; primary: string; fallback?: string; by: string }) {
  const banned = await prohibited(env, r.orgId);
  for (const m of [r.primary, r.fallback].filter(Boolean) as string[]) {
    const e = await entry(env, m);
    if (!e) return { ok: false, reason: `${m} is not in the catalog` };
    if (banned.includes(e.provider)) return { ok: false, reason: `${r.orgId}'s policy prohibits ${e.provider}` };
    if (!(await isQualified(env, r.orgId, r.dutyId, m))) return { ok: false, reason: `${m} is not qualified for ${r.dutyId}` };
  }
  await db(env).transaction([
    { sql: `insert into port_routes (org_id, duty_id, primary_model, fallback_model, set_by) values ($1, $2, $3, $4, $5)
      on conflict (org_id, duty_id) do update set primary_model = excluded.primary_model, fallback_model = excluded.fallback_model, set_by = excluded.set_by`,
      params: [r.orgId, r.dutyId, r.primary, r.fallback ?? null, r.by] },
    { sql: `insert into port_route_changes (org_id, duty_id, primary_model, fallback_model, set_by) values ($1, $2, $3, $4, $5)`, params: [r.orgId, r.dutyId, r.primary, r.fallback ?? null, r.by] },
  ]);
  return { ok: true };
}

/** Which models may serve this request, in order. Policy first: a prohibited provider is removed before anything else.
 *  Capability second. Cost last: only if neither routed model is left, the cheapest qualified, allowed, capable one. */
export async function route(env: Env, orgId: string, dutyId: string): Promise<{ ok: true; models: Entry[] } | { ok: false; reason: string }> {
  const banned = await prohibited(env, orgId);
  const all = (await catalog(env)).filter((e) => !banned.includes(e.provider)).filter((e) => e.capabilities.structuredOutput);
  const [r] = await db(env).query(`select primary_model, fallback_model from port_routes where org_id = $1 and duty_id = $2`, [orgId, dutyId]);
  const routed = [r?.primary_model, r?.fallback_model].map((m) => all.find((e) => e.model === m)).filter(Boolean) as Entry[];
  if (routed.length) return { ok: true, models: routed };
  const spare: Entry[] = [];
  for (const e of all.sort((a, b) => callCost(a, 3000, 400) - callCost(b, 3000, 400)))
    if (await isQualified(env, orgId, dutyId, e.model)) spare.push(e);
  return spare.length ? { ok: true, models: spare.slice(0, 1) } : { ok: false, reason: `no allowed, qualified model for ${dutyId}; stopped, ask the owner` };
}

// ---- 4. The call, with the outbound log written before the request leaves
export type ModelReply = { text: string; cost: number; responseId: string; model: string };
/** previousResponseId is passed through for a provider that keeps conversations. Only that provider can read it: build requests from the record instead (39.3). */
export type ModelRequest = { dutyId?: string; taskId?: string; messages?: Message[]; previousResponseId?: string };

export async function propose(env: Env, orgId: string, step: string, req: ModelRequest = {}): Promise<ModelReply> {
  const dutyId = req.dutyId ?? "supplier-payments";
  const r = await route(env, orgId, dutyId);
  if (!r.ok) throw new Error(r.reason);
  const messages = req.messages ?? [];
  let last: unknown;
  for (const [i, e] of r.models.entries()) {
    const body = { provider: e.provider, model: e.model, orgId, taskId: req.taskId, step, messages };
    const [row] = await db(env).query(`insert into model_requests (org_id, duty_id, task_id, provider, model, step, bytes, outcome)
      values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`, [orgId, dutyId, req.taskId ?? null, e.provider, e.model, step, JSON.stringify(body).length, i ? "failover" : "sent"]);
    try {
      const reply = await send({ ...body, previousResponseId: req.previousResponseId, key: vaultKey(env, orgId, "MODEL") });
      const cost = callCost(e, reply.inputTokens, reply.outputTokens);
      await db(env).query(`update model_requests set cost = $1 where id = $2`, [cost.toFixed(8), row.id]);
      calls++;
      return { text: reply.text, cost, responseId: reply.id, model: e.model };
    } catch (err) {
      last = err;
      await db(env).query(`update model_requests set outcome = 'error' where id = $1`, [row.id]);
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export async function requests(env: Env, orgId: string) {
  return (await db(env).query(`select * from model_requests where org_id = $1 order by id`, [orgId])).map((r: any) => ({
    orgId: r.org_id, dutyId: r.duty_id, taskId: r.task_id, provider: r.provider, model: r.model, step: r.step, bytes: Number(r.bytes),
    cost: r.cost === null ? null : Number(r.cost), outcome: r.outcome,
  }));
}

