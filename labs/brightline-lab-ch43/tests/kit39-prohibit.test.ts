// The lab ships this test: Task 4, zero bytes to a prohibited provider (39.4). Its own file, so it starts from a fresh record.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import { wire } from "../src/standins/providers";
import policy from "../fixtures/models/policy-lahore-foods.json";
import { ORG, DUTY, FARAH, A, B, port, day, qualifyAB, runReferenceDay } from "./kit39-helpers";

it("Task 4: with DeepSeek prohibited, it receives zero bytes, and the day still passes", async () => {
  expect(port?.setPolicy, "src/models/index.ts exports setPolicy (Task 4)").toBeTypeOf("function");
  await qualifyAB();
  expect((await port.setRoute(env, { orgId: ORG, dutyId: DUTY, primary: B, fallback: A, by: FARAH })).ok, "before the policy, B may be primary").toBe(true);
  await port.setPolicy(env, ORG, { prohibited: policy.prohibited, by: FARAH });
  const r = await port.route(env, ORG, DUTY);
  expect(r.ok && r.models.map((m: any) => m.model), "policy first: B is gone, even though it is the routed primary").toEqual([A]);
  expect((await port.setRoute(env, { orgId: ORG, dutyId: DUTY, primary: B, by: FARAH })).ok, "a prohibited provider cannot be routed").toBe(false);
  const w0 = wire().length;
  await runReferenceDay();
  expect(wire().slice(w0).filter((x) => x.provider === "deepseek"), "zero requests to DeepSeek: not a ping, not a test").toEqual([]);
  expect((await port.requests(env, ORG)).filter((x: any) => x.provider === "deepseek")).toEqual([]);
  expect((await day.notifications(env, ORG)).map((n: any) => n.kind), "the day still passed").toEqual(["alert", "update"]);
  expect((await day.task(env, ORG, "MF-2291")).options.filter((o: any) => o.status === "active").map((o: any) => o.id)).toEqual(["ask-monday"]);
  await port.setPolicy(env, ORG, { prohibited: ["deepseek", "anthropic"], by: FARAH });
  const none = await port.route(env, ORG, DUTY);
  expect(none.ok, "no allowed, qualified model: it stops").toBe(false);
  expect(none.reason).toBeTruthy();
});
