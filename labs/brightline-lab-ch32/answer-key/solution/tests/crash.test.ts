// Lab 32 answer key, Task 1: the three failure tests, on recorded answers. No key needed.
import { env, runDurableObjectAlarm, evictDurableObject } from "cloudflare:test";
import { describe, it, expect } from "vitest";

const ledger = () => env.LEDGER.getByName("ledger");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const worker = (id: string): any => env.AP_WORKER.getByName(id); // a fresh stub: an old one breaks after a crash

async function untilParked(id: string) {
  for (let i = 0; i < 50; i++) { const s = await worker(id).status(); if (s.approvals.length) return s.approvals[0]; await sleep(50); }
  throw new Error("never parked on approval");
}
async function finish(id: string, op: string) {
  for (let i = 0; i < 10; i++) {
    try { return await worker(id).wait(op); } catch { await runDurableObjectAlarm(worker(id)).catch(() => {}); await sleep(100); }
  }
  throw new Error("run did not finish");
}

describe("AP worker", () => {
  it("(a) posts exactly once when the object dies right after the ledger call", async () => {
    await worker("conv-a").submit("Pay invoice INV-1001", "op-a");
    const t = await untilParked("conv-a");
    await ledger().armCrash();
    await worker("conv-a").answer(t.taskId, true, "ana.morales").catch(() => {});
    const done = await finish("conv-a", "op-a");
    const r = await ledger().report();
    expect(done.status).toBe("done");
    expect(r.posts.filter((p: any) => p.invoice === "INV-1001")).toHaveLength(1);
    expect(r.postCalls).toBe(2); // the tool ran again after the crash, with the same key
  });

  it("(b) a run waiting for approval is still waiting after a restart", async () => {
    await worker("conv-b").submit("Pay invoice INV-1001", "op-b");
    await untilParked("conv-b");
    await evictDurableObject(worker("conv-b"));
    const s = await worker("conv-b").status();
    expect(s.approvals).toHaveLength(1);
    expect(s.pending[0].status).toBe("running");
  });

  it("(c) a rejection reaches the model as a result, not an error", async () => {
    const before = (await ledger().report()).postCalls;
    await worker("conv-c").submit("Pay invoice INV-1001", "op-c");
    const t = await untilParked("conv-c");
    await worker("conv-c").answer(t.taskId, false, "ana.morales");
    const done = await finish("conv-c", "op-c");
    expect(done.status).toBe("done");
    expect(done.text).toContain("Not posted");
    expect((await ledger().report()).postCalls).toBe(before); // nothing posted
  });
});
