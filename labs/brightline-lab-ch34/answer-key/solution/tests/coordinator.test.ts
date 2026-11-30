// Lab 34 answer key, Step 6: the five concurrency tests of 34.7 (the fourth is test 6 in reconcile.test.ts).
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { conversation, finish, postsFor, sleep } from "./helpers";
import { coordinator, signed } from "./recon-helpers";
import { exports } from "cloudflare:workers";

describe("one coordinator per worker", () => {
  it("twenty reservations at once against room for fifteen: exactly fifteen succeed", async () => {
    const c = env.COORDINATOR.getByName("coordinator-budget-test");
    await c.setBudget(15, 0);
    const r = await Promise.all(Array.from({ length: 20 }, (_, i) => c.reserve(1, `call ${i}`)));
    expect(r.filter((x) => x.ok)).toHaveLength(15);
    expect((await c.budget()).spentUsd).toBe(15);
  });

  it("two conversations lock Acme's payment run: one gets it", async () => {
    const c = coordinator();
    const [a, b] = await Promise.all([c.lock("payrun:acme", "conv-a"), c.lock("payrun:acme", "conv-b")]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    await c.unlock("payrun:acme", a.ok ? "conv-a" : "conv-b");
  });

  it("two releases switched on at once from the same current release: one succeeds", async () => {
    const c = env.COORDINATOR.getByName("coordinator-release-test");
    const current = await c.activeRelease();
    const [a, b] = await Promise.all([c.activateRelease("34.2", current), c.activateRelease("34.3", current)]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
  });

  it("a holder that crashed: its lock expires", async () => {
    const c = coordinator();
    expect((await c.lock("supplier:Test", "dead-holder", 100)).ok).toBe(true);
    expect((await c.lock("supplier:Test", "someone-else")).ok).toBe(false);
    await sleep(150);
    expect((await c.lock("supplier:Test", "someone-else")).ok).toBe(true);
    await c.unlock("supplier:Test", "someone-else");
  });

  it("every model call reserves: an empty budget stops the conversation", async () => {
    const c = coordinator();
    const before = await c.budget();
    await c.setBudget(before.spentUsd); // no room left
    try {
      await conversation("b1").submit("Pay invoice INV-2109", "op-b1");
      expect((await finish("b1", "op-b1")).text).toContain("budget");
      expect(await postsFor("INV-2109")).toHaveLength(0);
    } finally { await c.setBudget(before.limitUsd); }
  });
});

describe("revoke (Task 7)", () => {
  it("held events wait, conversations refuse to post, and nothing is lost", async () => {
    const c = coordinator();
    await conversation("v1").submit("Pay invoice INV-2110", "op-v1"); // under $500
    await c.revoke("Task 7", "learner");
    try {
      // A web event while revoked is held, not processed.
      const ctxEvt = { eventId: "evt-held", type: "invoice.created", client: "acme", invoice: "INV-2112" };
      const { consume } = await import("../src/webhook");
      expect(await consume(env, ctxEvt as any)).toBe("held");
      // A conversation refuses to post.
      await conversation("v2").submit("Pay invoice INV-2113", "op-v2");
      expect((await finish("v2", "op-v2")).text).toContain("revoked");
      expect(await postsFor("INV-2113")).toHaveLength(0);
    } finally {
      const res = await (exports as any).default.fetch(new Request("http://localhost/coordinator/unrevoke", { method: "POST", body: "{}" }));
      expect((await res.json()).released).toEqual(["evt-held: routed"]);
    }
    await finish("acme-INV-2112", "evt-held");
    expect(await postsFor("INV-2112")).toHaveLength(1);
  });
});
