// Lab 34 answer key: the seven failure tests from spec-reconcile.md, on the Workflow.
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { coordinator, introspectWorkflowInstance, review, reviewLink, runs, sql, startRecon } from "./recon-helpers";
import { cost, models, qwenTiers } from "../src/model";
import haikuMatch from "../fixtures/haiku/match.json";
import economyMatch from "../fixtures/economy/match.json";

const pubs = async (id: string) => (await sql(`select key from publications where process_id = $1`, [id])).length;
const status = async (id: string) => (await sql(`select status from processes where process_id = $1`, [id]))[0]?.status;
const instance = (id: string) => introspectWorkflowInstance(env.RECONCILE, id);

describe("spec-reconcile.md failure tests", () => {
  it("1. a step fails twice, then succeeds: the run carries on from that step", async () => {
    const id = "recon-acme-2026-11-t1";
    await using wf = await instance(id);
    await wf.modify(async (m) => { await m.disableRetryDelays(); await m.mockStepError({ name: "fetch purchase orders" }, new Error("accounting system timeout"), 2); });
    await startRecon("acme", "2026-11", "t1");
    await reviewLink(id);
    expect(await runs(id, "fetch invoices")).toBe(1);        // the step before did not run again
    expect(await runs(id, "fetch purchase orders")).toBe(1); // two failures, then its one real run
    expect(await runs(id, "match by rule")).toBe(1);
  });

  it("2. interrupted during step 4: steps 1 to 3 do not run again", async () => {
    const id = "recon-lahore-foods-2026-11-t2";
    await using wf = await instance(id);
    await wf.modify(async (m) => { await m.disableRetryDelays(); });
    await startRecon("lahore-foods", "2026-11", "t2", { faults: { matchInterruptOnce: true } });
    await reviewLink(id);
    expect(await runs(id, "match by rule")).toBe(2);         // interrupted once, then done
    for (const s of ["fetch invoices", "fetch purchase orders", "clean records"]) expect(await runs(id, s)).toBe(1);
  });

  it("3. rejected: nothing is published, and the run ends as rejected with the reason", async () => {
    const id = "recon-acme-2026-11-t3";
    await using wf = await instance(id);
    await startRecon("acme", "2026-11", "t3");
    expect((await review(await reviewLink(id), false, "two exceptions are not explained")).result).toBe("sent");
    await wf.waitForStatus("complete");
    expect(await wf.getOutput()).toMatchObject({ status: "rejected", reason: "rejected by ana.morales: two exceptions are not explained" });
    expect(await pubs(id)).toBe(0);
    expect(await status(id)).toBe("rejected");
  });

  it("4. no review in time: escalates and does not publish", async () => {
    const id = "recon-acme-2026-11-t4";
    await using wf = await instance(id);
    await wf.modify(async (m) => { await m.forceEventTimeout({ name: "wait for review" }); });
    await startRecon("acme", "2026-11", "t4");
    await wf.waitForStatus("complete");
    expect(await wf.getOutput()).toMatchObject({ status: "escalated" });
    expect(await pubs(id)).toBe(0);
    expect(await status(id)).toBe("escalated");
  });

  it("5. step 9 runs twice: the report is published once", async () => {
    const id = "recon-acme-2026-11-t5";
    await using wf = await instance(id);
    await wf.modify(async (m) => { await m.disableRetryDelays(); });
    await startRecon("acme", "2026-11", "t5", { faults: { publishFailAfterWrite: 1 } });
    await review(await reviewLink(id), true);
    await wf.waitForStatus("complete");
    expect(await runs(id, "publish report")).toBe(2);
    expect(await pubs(id)).toBe(1);
    expect(await status(id)).toBe("published");
  });

  it("6. revoked while waiting for review: stops before step 9", async () => {
    const id = "recon-acme-2026-11-t6";
    await using wf = await instance(id);
    await startRecon("acme", "2026-11", "t6");
    const link = await reviewLink(id);
    await coordinator().revoke("test 6", "learner");
    try {
      await review(link, true);
      await wf.waitForStatus("complete");
      expect(await wf.getOutput()).toMatchObject({ status: "stopped" });
      expect(await pubs(id)).toBe(0);
      expect(await runs(id, "publish report")).toBe(0);
    } finally { await coordinator().unrevoke("learner"); }
  });

  it("7. the model step uses up its budget: the rest are marked 'needs a person'", async () => {
    const id = "recon-acme-2026-11-t7";
    await using wf = await instance(id);
    const f = env.MODEL === "economy" ? economyMatch : haikuMatch;
    const perCall = cost({ inputM: f.usage.input / 1e6, outputM: f.usage.output / 1e6 }, env.MODEL === "economy" ? qwenTiers.short : models.haiku.peak);
    await startRecon("acme", "2026-11", "t7", { budgetUsd: perCall * 2.5 }); // room for two calls of four
    await reviewLink(id);
    const out: any = await wf.waitForStepResult({ name: "model on unclear cases" });
    expect(out.suggested).toHaveLength(2);
    expect(out.needsPerson.filter((x: any) => x.why === "model budget used up")).toHaveLength(2);
  });

  it("a second review click is refused", async () => {
    const id = "recon-acme-2026-11-t8";
    await using wf = await instance(id);
    await startRecon("acme", "2026-11", "t8");
    const link = await reviewLink(id);
    expect((await review(link, true)).result).toBe("sent");
    expect((await review(link, true)).error).toBe("link already used");
    await wf.waitForStatus("complete");
    expect(await pubs(id)).toBe(1);
  });
});
