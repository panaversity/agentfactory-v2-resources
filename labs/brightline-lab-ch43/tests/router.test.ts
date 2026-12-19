// Lab 35 answer key, Steps 3 and 5: the router and the context planner.
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { callRouted, gatewayPlan, planContext, route } from "../src/router";
import { sql } from "./platform-helpers";

describe("the router (Step 3)", () => {
  it("Acme's extraction never goes to a Singapore model; Lahore Foods' does", async () => {
    const acme: any = await route(env, "extract", "acme", "business");
    const lahore: any = await route(env, "extract", "lahore-foods", "business");
    expect([acme.primary, ...acme.fallbacks].map((m: any) => m.region)).not.toContain("sg");
    expect(acme.primary.id).toBe("claude-haiku-5-5");
    expect(lahore.primary.id).toBe("qwen3.7-flash");
  });

  it("a withdrawn model is never chosen, however cheap", async () => {
    for (const a of ["extract", "judge", "exception"] as const) for (const t of ["acme", "lahore-foods"]) {
      const r: any = await route(env, a, t, "business");
      if (r.ok) expect([r.primary, ...r.fallbacks].map((m: any) => m.id)).not.toContain("old-economy-1");
    }
  });

  it("the cheapest model that scores above the minimum wins; a low score never does", async () => {
    const judge: any = await route(env, "judge", "lahore-foods", "business");
    expect(judge.primary.id).toBe("claude-haiku-5-5");              // Qwen is cheaper but scores 0.75 < 0.85
    const exc: any = await route(env, "exception", "acme", "business");
    expect(exc.primary.id).toBe("claude-sonnet-5-5");               // only Sonnet reaches 0.95
  });

  it("when every allowed model fails, the call is refused, not sent elsewhere", async () => {
    const tried: string[] = [];
    const r = await callRouted(env, "extract", { tenantId: "acme", workerId: "ap-acme", workerVersion: 1 }, "business",
      async (m) => { tried.push(m.id); throw new Error("provider down"); });
    expect(r.ok).toBe(false);
    expect(tried.every((id) => ["claude-haiku-5-5", "claude-sonnet-5-5"].includes(id))).toBe(true);
    const [d] = await sql(`select reason from decisions where action = 'route:extract' order by at desc`);
    expect(d.reason).toContain("escalated to a person");
  });

  it("the gateway plan lists the primary, then the fallbacks, from the same filtered set", async () => {
    const r: any = await route(env, "extract", "acme", "business");
    const plan = gatewayPlan(r, { correlation: "corr-x", tenant: "acme" });
    expect(plan.map((p) => p.model)).toEqual(["claude-haiku-5-5", "claude-sonnet-5-5"]);
    expect(plan[0].metadata.correlation).toBe("corr-x");
  });

  it("a data class no model may see is refused", async () => {
    expect((await route(env, "extract", "acme", "regulated")).ok).toBe(false);
  });
});

describe("the context planner (Step 5)", () => {
  const items = [
    { name: "role", tokens: 800, required: true }, { name: "limits", tokens: 200, required: true },
    { name: "invoice", tokens: 1_500, required: true }, { name: "po", tokens: 900, required: true },
    { name: "supplier history", tokens: 6_000, required: false, priority: 2 }, { name: "similar cases", tokens: 9_000, required: false, priority: 1 },
  ];
  it("required items are never dropped; optional ones go by priority while they fit", () => {
    const p: any = planContext("judge", items);
    expect(p.kept).toEqual(["role", "limits", "invoice", "po", "supplier history"]);
    expect(p.dropped).toEqual(["similar cases"]);
    expect(p.tokens).toBeLessThanOrEqual(16_000);
  });
  it("if the required items do not fit, the call goes to a larger budget, or to a person", () => {
    expect((planContext("extract", [...items, { name: "line items", tokens: 2_000, required: true }]) as any).escalate).toEqual({ to: "larger-budget", activity: "judge" });
    expect((planContext("exception", [{ name: "contract bundle", tokens: 50_000, required: true }]) as any).escalate).toEqual({ to: "person" });
  });
});
