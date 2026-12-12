// Lab 34 answer key, Task 2: web events and the schedule.
import { env, createMessageBatch, getQueueResult, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, it, expect } from "vitest";
import { queueHandler } from "../src/webhook";
import { scheduled } from "../src/worker";
import { conversation, finish, postsFor } from "./helpers";
import { reviewLink, signed, sql } from "./recon-helpers";

const event = (id: string, invoice: string) => ({ eventId: id, type: "invoice.created", client: "acme", invoice });
async function deliver(...bodies: any[]) {
  const ctx = createExecutionContext();
  const batch = createMessageBatch("brightline-invoices", bodies.map((body, i) => ({ id: `m${i}`, timestamp: new Date(), attempts: 1, body })));
  await queueHandler(batch as any, env);
  await waitOnExecutionContext(ctx);
  return getQueueResult(batch, ctx);
}

describe("web events", () => {
  it("a bad signature is refused", async () => {
    const res = await (exports as any).default.fetch(await signed(event("evt-bad", "INV-2104"), "the-wrong-secret"));
    expect(res.status).toBe(401);
  });

  it("a good signature is queued and answered at once", async () => {
    const res = await (exports as any).default.fetch(await signed(event("evt-ok", "INV-2105")));
    expect(res.status).toBe(200);
  });

  it("the same event three times reaches the worker once", async () => {
    const e = event("evt-3x", "INV-2106");
    await deliver(e); await deliver(e); await deliver(e);
    await finish("acme-INV-2106", "evt-3x");
    expect(await postsFor("INV-2106")).toHaveLength(1);
    const [row] = await sql(`select status, attempts from web_events where event_id = $1`, ["evt-3x"]);
    expect(row).toMatchObject({ status: "routed", attempts: 3 });
  });

  it("a crash in the consumer after recording the ID does not lose the invoice", async () => {
    const first = await deliver({ ...event("evt-crash", "INV-2108"), crashAfterRecord: true });
    expect(first.retryMessages).toHaveLength(1);                       // the queue will deliver it again
    const [seen] = await sql(`select status from web_events where event_id = $1`, ["evt-crash"]);
    expect(seen.status).toBe("seen");                                   // recorded, not yet routed
    await deliver(event("evt-crash", "INV-2108"));                      // the redelivery
    await finish("acme-INV-2108", "evt-crash");
    expect(await postsFor("INV-2108")).toHaveLength(1);
  });
});

describe("the schedule", () => {
  it("runs at 06:00 on the 1st in each client's time zone, and twice starts one", async () => {
    // 06:00 on 1 December in Chicago is 12:00 UTC.
    const at = Date.parse("2026-12-01T12:00:00Z");
    expect(await scheduled(at, env)).toEqual(["recon-acme-2026-11"]);
    expect(await scheduled(at, env)).toEqual(["recon-acme-2026-11 (already running)"]);
    // 06:00 in Karachi is 01:00 UTC; at 12:00 UTC it is 17:00 there, so Lahore Foods did not start.
    expect(await scheduled(Date.parse("2026-12-01T01:00:00Z"), env)).toEqual(["recon-lahore-foods-2026-11"]);
    expect(await scheduled(Date.parse("2026-12-02T12:00:00Z"), env)).toEqual([]);
    const [p] = await sql(`select status, authorized_by from processes where process_id = $1`, ["recon-acme-2026-11"]);
    expect(p).toMatchObject({ authorized_by: "schedule" });
    // Wait until both Workflows reach their review. One still working when this file ends can fail the run.
    await reviewLink("recon-acme-2026-11");
    await reviewLink("recon-lahore-foods-2026-11");
  });
});
