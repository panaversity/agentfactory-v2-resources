// Lab 35 answer key, Steps 3 and 5: the model router and the context planner.
import { db } from "./db";
import { record, type TrustedContext } from "./contract";

export type Activity = "extract" | "judge" | "exception" | "reflect";
export type ModelRow = {
  id: string; provider: string; route: string; region: string; price_in: string; price_out: string;
  context_limit: number; scores: Record<string, number>; data_classes: string[]; status: string;
};

/** The minimum score an activity needs, from spec-platform.md. */
export const MIN_SCORE: Record<Activity, number> = { extract: 0.9, judge: 0.85, exception: 0.95, reflect: 0.85 };
/** A typical call of each activity, used to rank models by price (from Lab 33's measurements). */
export const TYPICAL: Record<Activity, { input: number; output: number }> = {
  extract: { input: 3_000, output: 200 }, judge: { input: 12_000, output: 1_000 }, exception: { input: 20_000, output: 1_500 },
  reflect: { input: 40_000, output: 2_000 },   // Lab 36: one dreaming question
};

const parse = (r: any): ModelRow => ({ ...r, context_limit: Number(r.context_limit),
  scores: typeof r.scores === "string" ? JSON.parse(r.scores) : r.scores,
  data_classes: typeof r.data_classes === "string" ? JSON.parse(r.data_classes) : r.data_classes });

export const callCost = (m: Pick<ModelRow, "price_in" | "price_out">, u: { input: number; output: number }) =>
  (u.input * Number(m.price_in) + u.output * Number(m.price_out)) / 1e6;

export type Route = { ok: true; primary: ModelRow; fallbacks: ModelRow[] } | { ok: false; reason: string };

/** Choose from the registry: active, allowed for the tenant's regions and the data class, scored
 *  above the minimum for this activity; cheapest first, then best score. Fallbacks come from the
 *  same filtered list, so a fallback can never break the tenant's rules. */
/** Lab 36: `exclude` keeps a model out of the list, such as a candidate's author when choosing its judge. */
export async function route(env: Env, activity: Activity, tenantId: string, dataClass: string, opts: { exclude?: string[]; probation?: boolean } = {}): Promise<Route> {
  const [t] = await db(env).query(`select regions from tenants where id = $1`, [tenantId]);
  if (!t) return { ok: false, reason: `unknown tenant ${tenantId}` };
  const regions: string[] = typeof t.regions === "string" ? JSON.parse(t.regions) : t.regions;
  const models = (await db(env).query(`select * from model_registry where status = 'active' or (status = 'probation' and $1 = 1)`, [opts.probation ? 1 : 0])).map(parse)
    .filter((m) => !(opts.exclude ?? []).includes(m.id))
    .filter((m) => regions.includes(m.region))
    .filter((m) => m.data_classes.includes(dataClass))
    .filter((m) => (m.scores[activity] ?? 0) >= MIN_SCORE[activity])
    .sort((a, b) => callCost(a, TYPICAL[activity]) - callCost(b, TYPICAL[activity]) || b.scores[activity] - a.scores[activity]);
  if (!models.length) return { ok: false, reason: `no allowed model scores ${MIN_SCORE[activity]} on ${activity} for ${tenantId}` };
  return { ok: true, primary: models[0], fallbacks: models.slice(1) };
}

/** The AI Gateway request for a route: the primary, then each fallback, each with the
 *  correlation metadata. The Gateway tries them in this order; it never adds a model. */
export function gatewayPlan(r: Extract<Route, { ok: true }>, meta: Record<string, string>) {
  return [r.primary, ...r.fallbacks].map((m) => ({ provider: m.provider, route: m.route, model: m.id, metadata: meta }));
}

/** Call through the route. When every allowed model fails, refuse and escalate: never send elsewhere. */
export async function callRouted<T>(env: Env, activity: Activity, ctx: TrustedContext, dataClass: string,
                                    call: (m: ModelRow) => Promise<T>): Promise<{ ok: true; model: string; value: T } | { ok: false; reason: string }> {
  const r = await route(env, activity, ctx.tenantId, dataClass);
  if (!r.ok) { await record(env, ctx, `route:${activity}`, "deny", r.reason); return r; }
  for (const m of [r.primary, ...r.fallbacks]) {
    try { return { ok: true, model: m.id, value: await call(m) }; } catch { /* the next allowed model */ }
  }
  const reason = `every allowed model failed for ${activity}; escalated to a person`;
  await record(env, ctx, `route:${activity}`, "deny", reason);
  return { ok: false, reason };
}

// ---- Step 5: the context planner
export type ContextItem = { name: string; tokens: number; required: boolean; priority?: number };
/** Token budgets per activity, from spec-platform.md. */
export const CONTEXT_BUDGET: Record<Activity, number> = { extract: 4_000, judge: 16_000, exception: 32_000, reflect: 64_000 };

/** Keep every required item; add optional items by priority while they fit. If the required
 *  items alone do not fit, the call goes to a model with a larger budget, or to a person. */
export function planContext(activity: Activity, items: ContextItem[], budget = CONTEXT_BUDGET[activity]) {
  const required = items.filter((i) => i.required);
  const need = required.reduce((s, i) => s + i.tokens, 0);
  if (need > budget) {
    const larger = (["extract", "judge", "exception"] as Activity[]).find((a) => CONTEXT_BUDGET[a] >= need);   // work activities only
    return { ok: false as const, escalate: larger ? { to: "larger-budget" as const, activity: larger } : { to: "person" as const }, tokens: need };
  }
  const kept = [...required]; let tokens = need; const dropped: string[] = [];
  for (const i of items.filter((x) => !x.required).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))) {
    if (tokens + i.tokens <= budget) { kept.push(i); tokens += i.tokens; } else dropped.push(i.name);
  }
  return { ok: true as const, kept: kept.map((i) => i.name), dropped, tokens };
}
