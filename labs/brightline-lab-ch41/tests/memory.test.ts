// Lab 36 answer key, Steps 1 and 2: experience records, permission-first search, and the model switch.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import { as, learn, learningWorker, sql, USERS } from "./learning-helpers";
import { finishAssignment } from "./platform-helpers";
import { searchMemories } from "../src/memory";
import { embed } from "../src/embed";
import { SWITCH } from "../src/learning-fixtures";
import visible from "../fixtures/learning/golden-visible.json";

const acme = { tenantId: "acme", workerId: "ap-acme-mem", workerVersion: 1 };

beforeAll(async () => { await learningWorker("ap-acme-mem"); });

describe("Step 1: experience records", () => {
  it("one record per recorded assignment: 300, and loading again writes none", async () => {
    const [{ n }] = await sql(`select count(*) as n from experience_records where worker_id = 'ap-acme-mem'`);
    expect(Number(n)).toBe(300);
    expect((await learn(USERS.acmeManager, "ap-acme-mem", "load-month", {})).written).toBe(0);
  });

  it("a real assignment writes its record once, however often its end is read", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme-mem", subject: "INV-A2001", idemKey: "m-1" })).body;
    await finishAssignment(a);
    await finishAssignment(a);                       // a replay of the same operation
    const rows = await sql(`select release, outcome, invoice from experience_records where assignment_id = $1`, [a.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ outcome: "accepted", invoice: "INV-A2001" });
  });
});

describe("Step 1: search is not permission", () => {
  beforeAll(async () => {
    const add = (id: string, tenant: string, status: string, until: string | null) => sql(`insert into memories (id, tenant_id, worker_id, kind, scope, subject, body,
      embedding, candidate_id, evidence, valid_until, status) values ($1, $2, 'ap-acme-mem', 'semantic', 'supplier', 'Acme Supplies', $3, $4, $1, '[]', $5, $6)`,
      [id, tenant, `Acme Supplies puts the PO number in the footer (${id})`, JSON.stringify(embed("Acme Supplies puts the PO number in the footer")), until, status]);
    await add("m-ok", "acme", "verified", "2099-01-01");
    await add("m-expired", "acme", "verified", "2020-01-01");
    await add("m-proposed", "acme", "proposed", null);
    await add("m-lahore", "lahore-foods", "verified", null);
  });
  it("returns only the tenant's verified, unexpired memories, however similar the others are", async () => {
    const found = await searchMemories(env, acme, "Acme Supplies");
    expect(found.map((m) => m.id)).toEqual(["m-ok"]);
  });
});

describe("Step 2: the model switch", () => {
  it("the same verified memories are retrieved on both models, and the answers that need them use them", async () => {
    for (const id of ["mem-delta-freight.x", "mem-partial-delivery.y"]) {
      const subject = id.startsWith("mem-delta") ? "Delta Packaging freight cost centre" : "partial delivery open balance match";
      await sql(`insert into memories (id, tenant_id, worker_id, kind, scope, subject, body, embedding, candidate_id, evidence, status)
        values ($1, 'acme', 'ap-acme-mem', 'semantic', 'procedure', $2, $2, $3, $1, '[]', 'verified')`, [id, subject, JSON.stringify(embed(subject))]);
    }
    const retrieved: Record<string, Record<string, string[]>> = {};
    for (const model of ["haiku", "economy"]) {
      retrieved[model] = {};
      for (const q of visible.visible) {
        // Retrieval runs before any model: the model setting cannot change what is found.
        const found = (await searchMemories(env, acme, q.question, { limit: 3 })).filter((m) => m.score > 0.2).map((m) => m.id.split(".")[0]);
        retrieved[model][q.id] = found;
        for (const used of SWITCH[model][q.id].usedMemories) expect(found, `${model} ${q.id}`).toContain(used);
      }
    }
    expect(retrieved.economy).toEqual(retrieved.haiku);
    // The answers may differ: that difference is what you measure. Here the economy model answered V4 wrongly.
    expect(SWITCH.economy.V4.answer).not.toBe(SWITCH.haiku.V4.answer);
  });
});
