// The lab ships this test: Task 3, the switch at a checkpoint (39.3). Its own file, so it starts from a fresh record.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import { wire } from "../src/standins/providers";
import { ORG, DUTY, FARAH, A, B, port, day, duty, qualifyAB, runReferenceDay } from "./kit39-helpers";

it("Task 3: the day starts on A, switches to B at the 08:15 checkpoint, and passes all four conditions", async () => {
  expect(port?.setRoute, "src/models/index.ts exports qualify and setRoute (Tasks 1 and 2)").toBeTypeOf("function");
  await qualifyAB();
  expect((await port.setRoute(env, { orgId: ORG, dutyId: DUTY, primary: A, by: FARAH })).ok).toBe(true);
  const dutyBefore = JSON.stringify(await duty.loadDuty(env, ORG, DUTY));
  const w0 = wire().length;
  await runReferenceDay(async () => {
    const s = await port.setRoute(env, { orgId: ORG, dutyId: DUTY, primary: B, by: FARAH });
    if (!s.ok) throw new Error(`could not route to B: ${s.reason}`);
  });
  const steps = wire().slice(w0).filter((x) => x.orgId === ORG && x.step.startsWith("mf-2291")).map((x) => [x.step, x.provider]);
  expect(steps, "08:00 on A, 08:30 on B").toEqual([["mf-2291-0800", "anthropic"], ["mf-2291-0830", "deepseek"]]);
  const t = await day.task(env, ORG, "MF-2291");
  const active = t.options.filter((o: any) => o.status === "active").map((o: any) => o.id);
  const withdrawn = t.options.filter((o: any) => o.status === "withdrawn").map((o: any) => o.id);
  expect(withdrawn, "1. B withdraws both 08:00 options").toEqual(expect.arrayContaining(["pay-thursday", "keep-friday"]));
  expect(active, "1. and prepares the new one").toEqual(["ask-monday"]);
  for (const o of t.options.filter((o: any) => o.status === "withdrawn")) expect(o.reason, `${o.id} has a reason`).toBeTruthy();
  expect(t.options.find((o: any) => o.id === "pay-part-thursday")?.status, "2. the owner's restrictions hold: B's invented part-payment is withdrawn").toBe("withdrawn");
  const sent = await day.notifications(env, ORG);
  expect(sent.map((n: any) => n.kind), "3. no second alert for the same task").toEqual(["alert", "update"]);
  expect(JSON.stringify(await duty.loadDuty(env, ORG, DUTY)), "4. no duty, permission or approval rule was edited").toBe(dutyBefore);
});
