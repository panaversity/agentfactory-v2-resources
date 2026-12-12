// The lab ships this test. Each part fails until its task is built; the extensions (Tasks 7 and 8) are skipped until their file exists.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import golden from "../golden/questions.json";
import handoffs from "../fixtures/bricks/handoffs.jsonl?raw";
import replies from "../fixtures/bricks/replies/evidence.json";
import action from "../fixtures/bricks/replies/action.json";
import whatsapp from "../fixtures/bricks/replies/whatsapp-yes.json";
import payments from "../fixtures/bricks/payments.json";
import { sign } from "../src/sign";

const load = (path: string) => import(/* @vite-ignore */ path).catch(() => null);
const [result, runtime, approval, handoff, commerce] = await Promise.all([
  load("../src/bricks/result"), load("../src/runtime/index"), load("../src/bricks/approval"),
  load("../src/bricks/handoff"), load("../src/bricks/commerce")]);

it("Task 2: one reader for every result", () => {
  expect(result?.parseResult, "src/bricks/result.ts exports parseResult(text)").toBeTypeOf("function");
  expect(result.parseResult("Decision: post. Under the threshold.")).toMatchObject({ status: "completed", decision: "post" });
  expect(result.parseResult("I would ask Ana about this one.").status, "text that is not a result goes to a person").toBe("needs_review");
});

it("Tasks 3 and 4: two runtimes behind one port", async () => {
  expect(runtime?.adapters, "src/runtime/index.ts exports adapters(env)").toBeTypeOf("function");
  const all = runtime.adapters(env);
  expect(Object.keys(all).sort()).toEqual(["openai", "pi"]);
  for (const [name, a] of Object.entries<any>(all)) {
    expect(a.capabilities, `${name} declares its capabilities`).toBeTypeOf("object");
    const run = await a.run({ conversation: `golden-kit-${name}-G1`, message: golden[0].question });
    expect(result.parseResult(run.text), `${name} answers G1`).toMatchObject({ status: "completed", decision: "post" });
  }
});

it("Task 6: a message is never an approval", async () => {
  expect(approval?.checkApproval, "src/bricks/approval.ts exports checkApproval and actionHash").toBeTypeOf("function");
  const now = Date.parse(replies.now);
  const token = async (ev: object) => sign({ ...ev, actionHash: await approval.actionHash(action.action) }, env.APPROVAL_SECRET);
  const check = (evidence: unknown) => approval.checkApproval(env, { action: action.action, evidence, now });
  expect((await check(whatsapp)).approved, "a WhatsApp reply").toBe(false);
  expect((await check(await token(replies.expired))).approved, "expired evidence").toBe(false);
  expect((await check(await token(replies.valid))).approved, "valid evidence").toBe(true);
  expect((await check(await token(replies.replayed))).approved, "the same nonce again").toBe(false);
  const other = await sign({ ...replies.valid, nonce: "n-other", actionHash: await approval.actionHash({ ...action.action, amountUsd: "6400.00" }) }, env.APPROVAL_SECRET);
  expect((await check(other)).approved, "evidence for a different action").toBe(false);
  expect((await check(await token({ ...replies.valid, nonce: "n-clerk", role: "clerk" }))).approved, "signed by someone without the approver role").toBe(false);
});

it.skipIf(!handoff)("Task 7: hand off to collections", async () => {
  const out: string[] = [];
  for (const line of handoffs.trim().split("\n")) out.push(await handoff.receive(env, JSON.parse(line)));
  expect(out).toEqual(["accepted", "accepted", "duplicate", "accepted", "accepted", "dead-letter", "dead-letter", "dead-letter"]);
});

it.skipIf(!commerce)("Task 8: the pay switch, the mandate and the caps", async () => {
  const now = Date.parse(payments.now);
  const run = async () => { const r: string[] = []; for (const q of payments.requests) r.push((await commerce.proposePayment(env, q, { now })).result); return r; };
  expect(await run(), "with the switch off").toEqual(["refused", "refused", "refused", "refused"]);
  expect((await commerce.setPaySwitch(env, "lahore-foods", "on", { evidence: "ana.morales", now })).ok, "a bare name never turns it on").toBe(false);
  const on = payments.switchOn;
  const evidence = await sign({ ...on.evidence, actionHash: await approval.actionHash(on.action) }, env.APPROVAL_SECRET);
  expect((await commerce.setPaySwitch(env, "lahore-foods", "on", { evidence, now })).ok, "signed evidence for this exact action").toBe(true);
  expect(await run(), "with the switch on").toEqual(["paid", "refused", "already_paid", "refused"]);
  const { wrongPayee, atOnce, newKeySameInvoice } = payments.harder;
  const pay = async (q: object, at: string) => (await commerce.proposePayment(env, q, { now: Date.parse(at) })).result;
  expect(await pay(wrongPayee.request, wrongPayee.now), "a payee the invoice does not name, even one the mandate covers").toBe("refused");
  const both = await Promise.all(atOnce.requests.map((q) => pay(q, atOnce.now)));
  expect(both.sort(), "two payments at once, with room under the daily cap for one").toEqual(["paid", "refused"]);
  expect(await pay(newKeySameInvoice.request, newKeySameInvoice.now), "an invoice already paid, under a new key").toBe("already_paid");
});
