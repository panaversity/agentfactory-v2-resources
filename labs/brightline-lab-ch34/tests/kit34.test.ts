// The lab ships this test. It fails until Lab 34's parts exist: the Workflow, the queue and the coordinator.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";

it("Lab 34's bindings exist (Steps 1, 2 and 6)", () => {
  expect((env as any).INVOICES, "the INVOICES queue (Step 1)").toBeDefined();
  expect((env as any).RECONCILE, "the RECONCILE Workflow (Step 2)").toBeDefined();
  expect((env as any).COORDINATOR, "the COORDINATOR Durable Object (Step 6)").toBeDefined();
});
