// Lab 44, Task 3: contract tests for the tote mover's driver (src/devices/tote-mover/), run against the vendor's
// simulator (machines/tote-mover/simulator.mjs), interface 1.4. Each test is one rule of API.md or of the reference
// file, so a new interface version shows here first, as a failing test, before anything runs on the floor.
import { describe, it, expect } from "vitest";
import { createToteMover } from "../../machines/tote-mover/simulator.mjs";
import { toteMover, VENDOR_API } from "../../src/devices/tote-mover";

const T0 = Date.parse("2027-06-09T10:15:00+05:00");
const job = (job_id: string, tote = "T-118", from = "line-end", to = "bay-2") => ({ job_id, tote, from, to });
function mover(opts: { battery?: number; rename?: Record<string, string> } = {}) {
  const m = createToteMover({ now: T0, battery: opts.battery ?? 40, rename: opts.rename });
  return { ...m, d: toteMover({ api: m.api, now: () => m.sim.now() }) };
}

describe("the tote mover's driver, against the vendor's simulator", () => {
  it("is tested with the interface the mover answers with", async () => {
    const { d } = mover();
    expect(VENDOR_API).toBe("1.4");
    expect(await d.health()).toMatchObject({ online: true });
    expect((await d.describe()).device).toBe("tote-mover-1");
  });

  it("gives a job, and the same id again is the same job, not a second one", async () => {
    const { d, sim } = mover();
    expect(await d.submit(job("c-1"))).toMatchObject({ accepted: true, duplicate: false });
    expect(await d.submit(job("c-1"))).toMatchObject({ accepted: true, duplicate: true });
    sim.advance(T0 + 200_000);
    expect(await d.job("c-1")).toMatchObject({ status: "delivered", tote: "T-118", to: "bay-2" });
    sim.advance(T0 + 400_000);
    expect(await d.state()).toMatchObject({ state: "idle", at: "line-end" });
  });

  it("can set nothing on the mover, and sends nothing but a job", async () => {
    const { d, api } = mover();
    expect(await d.write("speed", 1.5)).toMatchObject({ ok: false });
    expect(await api.submit_job({ ...job("c-2"), speed: 1.5 })).toMatchObject({ accepted: false });
  });

  it("passes on the mover's own refusal below 30 % battery", async () => {
    const { d } = mover({ battery: 28 });
    const r = await d.submit(job("c-3"));
    expect(r).toMatchObject({ accepted: false });
    expect((r as { reason: string }).reason).toMatch(/28[\s\S]*30/);
  });

  it("reports a job waiting at the door zone's edge, with why, and moving again once the door shuts", async () => {
    const { d, sim } = mover();
    await d.submit(job("c-4"));
    sim.door(true);
    sim.advance(T0 + 90_000);
    const w = await d.job("c-4");
    expect(w.status).toBe("waiting");
    expect(w.why).toMatch(/door/);
    sim.door(false);
    sim.advance(T0 + 95_000);
    expect((await d.job("c-4")).status).toBe("moving");
  });

  it("calls a delivery whose report never came not_confirmed, never delivered", async () => {
    const { d, sim } = mover();
    await d.submit(job("c-5"));
    sim.loseReport("c-5");
    sim.advance(T0 + 200_000);
    expect(await d.job("c-5")).toMatchObject({ status: "not_confirmed", tote: "T-118", to: "bay-2" });
  });

  it("doesn't guess at a word the interface didn't have", async () => {
    const { d, sim } = mover({ rename: { waiting: "paused" } });
    await d.submit(job("c-6"));
    sim.door(true);
    sim.advance(T0 + 90_000);
    expect(await d.job("c-6")).toMatchObject({ status: "unknown", vendor_status: "paused" });
  });

  it("stops, and only a person at the panel resets the mover: no new job until then", async () => {
    const { d, sim } = mover();
    await d.submit(job("c-7"));
    expect(await d.stop()).toEqual({ stopped: true });
    expect(await d.state()).toMatchObject({ state: "stopped", stopped: true });
    expect((await d.job("c-7")).status).toBe("failed");
    expect(await d.submit(job("c-8"))).toMatchObject({ accepted: false });
    sim.panelReset("kamran");
    expect(await d.submit(job("c-8"))).toMatchObject({ accepted: true });
  });

  it("can't cancel a job already delivered", async () => {
    const { d, sim } = mover();
    await d.submit(job("c-9"));
    sim.advance(T0 + 200_000);
    expect(await d.cancel("c-9")).toMatchObject({ cancelled: false });
  });
});
