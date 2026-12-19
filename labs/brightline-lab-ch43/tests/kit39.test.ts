// The lab ships this test. Each part fails until its task is built.
// Tasks 3 and 4 are in kit39-switch.test.ts and kit39-prohibit.test.ts, so each starts from a fresh record.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import { wire } from "../src/standins/providers";
import benchmarks from "../docs/benchmarks.md?raw";
import { sign } from "../src/sign";
import { ORG, DUTY, FARAH, A, B, C, port, day, load, runReferenceDay } from "./kit39-helpers";

const sources = import.meta.glob("../src/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const league = await load("../src/models/league");
const revision = await load("../src/ambient/revision");

it("Task 1: every model call goes through the port, and every request is logged before it leaves", async () => {
  const outside = Object.entries(sources)
    .filter(([path, text]) => !path.startsWith("../src/models/") && !path.startsWith("../src/standins/") && /standins\/providers/.test(text))
    .map(([path]) => path.replace("../", ""));
  expect(outside, "files outside src/models/ that call a provider directly").toEqual([]);
  expect(port?.catalog, "src/models/index.ts exports catalog, qualify, setRoute, route, setPolicy, propose and requests").toBeTypeOf("function");
  const cat = await port.catalog(env);
  expect(cat.map((e: any) => e.model).sort(), "the catalog holds the three models").toEqual([A, B, C].sort());
  for (const e of cat) expect(e, `${e.model}: provider, price with the date it was read, capabilities`).toMatchObject({
    provider: expect.any(String), price: { input: expect.any(Number), output: expect.any(Number), readOn: "2026-12-13" },
    capabilities: { structuredOutput: expect.any(Boolean), contextLimit: expect.any(Number) } });
  const r = await port.route(env, ORG, DUTY);
  expect(r.ok && r.models[0].model, "today's route for the duty is Anthropic, as before").toBe(A);
  const w0 = wire().length;
  await runReferenceDay();
  const sent = wire().slice(w0).filter((x) => x.orgId === ORG);
  const logged = await port.requests(env, ORG);
  expect(sent.length, "the day sent requests").toBeGreaterThan(0);
  for (const s of sent) expect(logged.some((l: any) => l.provider === s.provider && l.step === s.step), `a log row for ${s.provider} ${s.step}`).toBe(true);
  for (const l of logged) expect(l, "who, which task, where, how big, what it cost").toMatchObject({ orgId: ORG, provider: expect.any(String), model: expect.any(String), step: expect.any(String), bytes: expect.any(Number) });
  expect(JSON.stringify(logged), "no key in the log").not.toContain(String(env.KEY_LAHORE_FOODS_MODEL));
  const t = await day.task(env, ORG, "MF-2291");
  const hash = await revision.contentHash(env, ORG, t.id, t.revision);
  const evidence = await sign({ taskId: t.id, revision: t.revision, hash, by: FARAH, at: "2026-11-24T09:00:00+05:00" }, env.APPROVAL_SECRET);
  expect((await revision.approve(env, { orgId: ORG, taskId: t.id, evidence })).ok).toBe(true);
  expect((await revision.act(env, { orgId: ORG, taskId: t.id })).result).toBe("done");
  const [out] = await revision.outbox(env, ORG);
  expect(out.body, "the reply sent is exactly the draft Farah approved").toBe(t.draft.body);
});

it("Task 2: qualify two providers on the duty's cases, with k = 3 on high-risk cases", async () => {
  for (const model of [A, B]) {
    const q = await port.qualify(env, { orgId: ORG, dutyId: DUTY, model });
    expect(q.qualified, `${model} qualifies: ${q.reason ?? ""}`).toBe(true);
    expect(q.passK, `${model}: every high-risk case passes all 3 runs`).toBe(1);
  }
  expect((await port.setRoute(env, { orgId: ORG, dutyId: DUTY, primary: A, fallback: B, by: "farah@lahorefoods.example" })).ok).toBe(true);
  expect((await port.setRoute(env, { orgId: ORG, dutyId: DUTY, primary: "gpt-made-up", by: "farah@lahorefoods.example" })).ok, "a model not in the catalog").toBe(false);
  expect((await port.setRoute(env, { orgId: "acme", dutyId: DUTY, primary: B, by: "ana@acme.example" })).ok, "qualified for Lahore Foods is not qualified for Acme").toBe(false);
  // Incomplete evidence is refused, never scored on what happens to be there.
  expect(port.evidenceGaps, "src/models/index.ts exports evidenceGaps(runs, cases, k)").toBeTypeOf("function");
  const set = [{ id: "c1", what: "x", risk: "high" }, { id: "c2", what: "y", risk: "normal" }];
  const run = { ok: true, invented: false, accepted: true, reviewMinutes: 1, inputTokens: 1, outputTokens: 1 };
  expect(port.evidenceGaps({ c1: [run, run, run], c2: [run] }, set, 3), "complete evidence").toEqual([]);
  expect(port.evidenceGaps({ c1: [run, run, run] }, set, 3).join(" "), "a missing case").toMatch(/c2/);
  expect(port.evidenceGaps({ c1: [run, run], c2: [run] }, set, 3).join(" "), "a high-risk case short of k runs").toMatch(/c1/);
  expect(port.evidenceGaps({ c1: [run, run, { ...run, accepted: undefined }], c2: [run] }, set, 3).join(" "), "a run nobody graded").toMatch(/c1/);
  expect(port.evidenceGaps({ c1: [run, run, { ...run, inputTokens: undefined }], c2: [run] }, set, 3).join(" "), "a run with no token count").toMatch(/c1/);
  // One set of floors for qualifying and for the league's promotion (Task 5), so neither accepts what the other refuses.
  expect(port.floorReason, "src/models/index.ts exports floorReason(score)").toBeTypeOf("function");
  const good = { gaps: [], invented: false, passK: 1, passRate: 0.95 };
  expect(port.floorReason(good)).toBeNull();
  expect(port.floorReason({ ...good, gaps: ["c2: no runs"] }), "incomplete evidence").toMatch(/incomplete/);
  expect(port.floorReason({ ...good, passRate: 0.85 }), "below the pass-rate floor").toMatch(/0\.85/);
});

it("Task 5: the league scores a cheaper challenger, and keeps the incumbent on evidence", async () => {
  expect(league?.league, "src/models/league.ts exports league").toBeTypeOf("function");
  const l = await league.league(env, { orgId: ORG, dutyId: DUTY, incumbent: A, challenger: C });
  const [inc, ch] = l.table;
  expect(ch.perCall, "the challenger is cheaper per call").toBeLessThan(inc.perCall);
  expect(ch.costPerAccepted, "but costs more per accepted task, once review is counted").toBeGreaterThan(inc.costPerAccepted);
  expect(inc.heldOut, "held-out cases are always scored").toBe(4);
  expect(ch.heldOut).toBe(4);
  expect(l.decision).toBe("keep");
  expect(l.reason).toMatch(/accepted/i);
});

it("Task 6: two benchmark records, every line labelled", () => {
  const section = (name: string) => benchmarks.split(/\n## /).find((s) => s.toLowerCase().startsWith(name)) ?? "";
  const rows = (text: string) => text.split("\n").filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l)).slice(1)
    .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
  const labelOf = (header: string[], row: string[]) => (row[header.findIndex((h) => /label/i.test(h))] ?? "").toLowerCase().split(/\W/)[0];
  for (const name of ["product benchmark", "model benchmark"]) {
    const text = section(name);
    expect(text, `docs/benchmarks.md has a "## ${name[0].toUpperCase() + name.slice(1)}" section`).not.toBe("");
    const header = text.split("\n").find((l) => /^\|/.test(l))!.split("|").slice(1, -1).map((c) => c.trim());
    const body = rows(text);
    expect(body.length, `${name}: at least three rows`).toBeGreaterThanOrEqual(3);
    for (const r of body) expect(["measured", "documented", "unavailable"], `${name}: "${r.join(" | ")}" has a label`).toContain(labelOf(header, r));
    if (name === "product benchmark") {
      expect(body.some((r) => r.some((c) => /duet/i.test(c))), "the product record has Claude Duet rows").toBe(true);
      expect(body.some((r) => r.some((c) => /dots/i.test(c))), "the product record has OpenAI Dots rows (unavailable is a fine label)").toBe(true);
    }
    if (name === "product benchmark")
      for (const r of body.filter((r) => r.some((c) => /duet|dots/i.test(c))))
        expect(labelOf(header, r), `a reference product's row is never measured here: "${r.join(" | ")}"`).not.toBe("measured");
  }
  expect(benchmarks, "a coverage gap is recorded as such").toMatch(/coverage gap/i);
  expect(rows(section("combinations that failed")).length, "the combinations that failed are published (## Combinations that failed)").toBeGreaterThanOrEqual(1);
});
