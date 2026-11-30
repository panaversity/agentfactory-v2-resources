// Lab 32 answer key, Tasks 3 and 4: the same three tests on the SDK worker, before and after.
import { env, runDurableObjectAlarm, evictDurableObject } from "cloudflare:test";
import { describe, it, expect } from "vitest";

const ledger = () => env.LEDGER.getByName("ledger");
const invoicePosts = async () => (await ledger().report()).posts.filter((p: any) => p.invoice === "INV-1001").length;

for (const [label, ns, durable] of [["SDK, as built in Task 3", "SDK_WORKER", false], ["SDK, made durable in Task 4", "SDK_DURABLE", true]] as const) {
  describe(label, () => {
    const w = (id: string): any => (env as any)[ns].getByName(id);
    const crashTest = async () => {
      const id = `${ns}-a`;
      const before = await invoicePosts();
      expect((await w(id).submit("Pay invoice INV-1001")).status).toBe("waiting_for_approval");
      await ledger().armCrash();
      await w(id).answer(true, "ana.morales").catch(() => {});
      await runDurableObjectAlarm(w(id)).catch(() => {}); // the wake-up, if there is one
      expect(await invoicePosts()).toBe(before + 1);              // posted once
      expect((await w(id).status()).result).toContain("posted");  // and the run finished
    };
    if (durable) it("(a) posts exactly once, and finishes, after a crash", crashTest);
    else it.fails("(a) fails: after the crash nothing resumes or records the post", crashTest);

    it("(b) a run waiting for approval is still waiting after a restart", async () => {
      await w(`${ns}-b`).submit("Pay invoice INV-1001");
      await evictDurableObject(w(`${ns}-b`));
      expect((await w(`${ns}-b`).status()).waiting).toBe(true);
    });

    it("(c) a rejection reaches the model as a result", async () => {
      await w(`${ns}-c`).submit("Pay invoice INV-1001");
      const r = await w(`${ns}-c`).answer(false, "ana.morales");
      expect(r.text).toContain("Not posted");
    });
  });
}
