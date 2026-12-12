// Lab 38, Task 2: contract tests for the bricks this lab gives studs to.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import manifest from "../manifests/ap-lahore@1.json";
import { Manifest } from "../src/bricks/manifest";
import { ApResult, parseResult } from "../src/bricks/result";
import { authorize, contractFor } from "../src/contract";
import { db } from "../src/db";
import { apTools } from "../src/tools";
import { handoffQueue } from "../src/bricks/handoff";

it("the manifest names a contract that exists, and only tools that contract allows", async () => {
  const m = Manifest.parse(manifest);
  const c = await contractFor(env, "x", 0).catch(() => null); // no worker x: proves contractFor refuses an unknown version
  expect(c).toBeNull();
  const [row] = await db(env).query(`select body from contracts where id = $1`, [m.role_contract]);
  const body = typeof row.body === "string" ? JSON.parse(row.body) : row.body;
  for (const t of m.tools) expect(body.tools, t).toContain(t);
});

it("the $1,500 rule is in the role contract now, not in a prompt", async () => {
  await db(env).query(`insert into platform_workers (id, tenant_id, role, status, current_version) values ('ap-lahore-bricks', 'lahore-foods', 'accounts-payable', 'active', 1)`);
  await db(env).query(`insert into worker_versions (worker_id, version, contract_id, release, created_by) values ('ap-lahore-bricks', 1, 'ap-rc-5-lahore', '38.1', 'lab')`);
  const ctx = { tenantId: "lahore-foods", workerId: "ap-lahore-bricks", workerVersion: 1 };
  expect((await authorize(env, { kind: "tool", name: "post_invoice", tenantId: "lahore-foods", amountUsd: 1600 }, ctx)).result).toBe("deny");
  expect((await authorize(env, { kind: "tool", name: "post_invoice", tenantId: "lahore-foods", amountUsd: 1500, approved: true }, ctx)).result).toBe("allow");
});

it("every result a brick reads matches ApResult@2", () => {
  for (const t of ["Decision: refuse. Over the limit.", "Decision: maybe. Not sure.", "", "Decision: post."])
    expect(ApResult.safeParse(parseResult(t)).success, t).toBe(true);
  expect(parseResult("Decision: maybe. Not sure.").status).toBe("needs_review");
});

it("each tool is defined once, with a Zod schema", () => {
  const tools = apTools({} as any);
  expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length);
  for (const t of tools) expect(typeof t.parameters?.safeParse, t.name).toBe("function");
});

it("the handoff queue acks every message once, and sends what it cannot accept to the dead-letter queue", async () => {
  const sent: unknown[] = [];
  const fakeEnv = { ...env, HANDOFFS_DLQ: { send: async (b: unknown) => { sent.push(b); } } } as any;
  const acked: string[] = [];
  const msg = (body: any) => ({ body, attempts: 1, ack: () => acked.push(body.id ?? "?"), retry: () => acked.push("retry") });
  const good = { id: "H-900", from: "brightline-ap", to: "brightline-collections", tenantId: "acme", kind: "collect_overdue", subject: "CI-9", customer: "X",
    amount: "10.00", dueDate: "2026-12-01", deadline: "2026-12-19T12:00:00Z", hops: 1, traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4900-b7ad6b7169203331-01" };
  await handoffQueue({ queue: "brightline-handoffs", messages: [msg(good), msg(good), msg({ ...good, id: "H-901", tenantId: "someone-else" })] } as any, fakeEnv);
  expect(acked).toEqual(["H-900", "H-900", "H-901"]);
  expect(sent.length).toBe(1);
});
