// The lab ships this test. It fails until Lab 35's first parts exist: the platform tables, sign-in and the file store.
import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { it, expect } from "vitest";

it("Lab 35's platform exists (Steps 1, 2 and 7)", async () => {
  const records: any = env.RECORDS.getByName("records");
  const tenants = await records.query(`select id from tenants order by id`).catch(() => []);
  expect(tenants.map((t: any) => t.id), "the seed loaded: list 0004 and 0005 in src/migrations.ts (Step 1)").toEqual(["acme", "brightline", "lahore-foods"]);
  const res = await (exports as any).default.fetch(new Request("http://localhost/platform/workers"));
  expect(res.status, "the control plane refuses a caller who has not signed in (Step 2)").toBe(401);
  expect((env as any).FILES, "the FILES bucket (Step 7)").toBeDefined();
});
