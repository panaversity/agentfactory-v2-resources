// The lab ships this test. It fails until Lab 36's first parts exist: the learning tables and the two Workflows.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";

it("Lab 36's learning loop exists (Steps 1, 3 and 4)", async () => {
  const records: any = env.RECORDS.getByName("records");
  const held = await records.query(`select count(*) as n from heldout_cases`).catch(() => [{ n: 0 }]);
  expect(Number(held[0].n), "the seed loaded: list 0006 and 0007 in src/migrations.ts (Step 1)").toBe(12);
  expect((env as any).DREAMING, "the DREAMING Workflow (Step 3)").toBeDefined();
  expect((env as any).EVALUATE, "the EVALUATE Workflow (Step 4)").toBeDefined();
});
