// Lab 34 answer key, Tasks 3, 4, 6 and 8: the worker delegates, reports, shares a month, and reminds.
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { armCrash, conversation, DAY, finish, sleep, untilWaiting } from "./helpers";
import { introspectWorkflowInstance, reviewLink, sql } from "./recon-helpers";
import { consumeEvent, hourlyCheck } from "../src/process";

describe("the handoff (34.5)", () => {
  it("killed right after the Workflow is created: one instance, and the record catches up", async () => {
    const id = "recon-lahore-foods-2026-11";
    await using wf = await introspectWorkflowInstance(env.RECONCILE, id);
    await env.LEDGER.getByName("ledger").armCrash("after-create");
    await conversation("h1").submit("Reconcile Lahore Foods for November", "op-h1").catch(() => {});
    const done = await finish("h1", "op-h1");
    expect(done.text).toContain("already running");             // the replay found the first instance
    const [p] = await sql(`select status, conversation from processes where process_id = $1`, [id]);
    expect(p).toMatchObject({ conversation: "h1" });              // the outbox reached Postgres after the crash
    expect((await conversation("h1").outbox())[0]).toMatchObject({ eventId: `${id}:started`, sent: 1 });
    await reviewLink(id);                                         // the one Workflow runs on
  });

  it("the same outbox event three times is accepted once", async () => {
    const e = { eventId: "recon-x-2026-11:started", processId: "recon-x-2026-11", kind: "started", body: { client: "x", month: "2026-11" } };
    const r = [await consumeEvent(env, e), await consumeEvent(env, e), await consumeEvent(env, e)];
    expect(r.map((x) => x.accepted)).toEqual([true, false, false]);
    expect(await sql(`select event_id from process_events where event_id = $1`, [e.eventId])).toHaveLength(1);
  });

  it("a Workflow with no record shows up in the hourly check", async () => {
    await env.RECONCILE.create({ id: "recon-acme-2026-09", params: { client: "acme", month: "2026-09", processId: "recon-acme-2026-09" } });
    const problems = await hourlyCheck(env, ["2026-09"]);
    expect(problems.some((p) => p.startsWith("recon-acme-2026-09: a Workflow"))).toBe(true);
  });
});

describe("two conversations, one month (Task 6)", () => {
  it("both ask at once: one process, and both can report it", async () => {
    const id = "recon-acme-2026-11";
    await using wf = await introspectWorkflowInstance(env.RECONCILE, id);
    const [a, b] = await Promise.all([
      conversation("c6a").submit("Reconcile Acme for November", "op-6a"),
      conversation("c6b").submit("Reconcile Acme for November", "op-6b"),
    ]);
    const [da, db] = [await finish("c6a", "op-6a"), await finish("c6b", "op-6b")];
    expect([da.text, db.text].filter((t) => t.startsWith("started"))).toHaveLength(1);
    expect([da.text, db.text].filter((t) => t.includes("already running"))).toHaveLength(1);
    await reviewLink(id);
    expect(await sql(`select n from step_runs where key = $1`, [`${id}:fetch invoices`])).toEqual([{ n: 1 }]); // one Workflow ran
    await conversation("c6b").submit("Where is November's reconciliation?", "op-6c");
    expect((await finish("c6b", "op-6c")).text).toContain("recon-acme-2026-11: waiting_review");
    // While the Workflow runs, the worker still answers about a single invoice.
    await conversation("c6a").submit("Has invoice INV-1043 been paid?", "op-6d");
    expect((await finish("c6a", "op-6d")).text).toMatch(/INV-1043/);
  });
});

describe("a reminder through Lifecycle's jobs (Task 8)", () => {
  it("arrives after three days, while the invoice still waits for Ana", async () => {
    await conversation("r1").submit("Pay invoice INV-2118", "op-r1");
    await untilWaiting("r1");                                    // over $500: waits for Ana
    await conversation("r2").submit("Remind me on Friday if INV-2118 is not paid", "op-r2");
    expect((await finish("r2", "op-r2")).text).toContain("I will remind you");
    await conversation("r2").advance(3 * DAY + 60_000);
    expect((await conversation("r2").reminders())[0].fired).toBe(1);
    const done = await finish("r2", (await conversation("r2").reminders()).map((r: any) => `reminder-${r.id}`)[0]);
    expect(done.text).toContain("Reminder: INV-2118 is still not paid");
    expect((await conversation("r1").status()).approvals[0].status).toBe("waiting"); // and Ana's approval still waits
  });
});
