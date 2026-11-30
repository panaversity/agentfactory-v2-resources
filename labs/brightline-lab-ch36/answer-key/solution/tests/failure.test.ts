// Lab 33 answer key, Task 1: the seven failure tests from spec.md, on recorded answers.
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { advance, answer, armCrash, conversation, DAY, finish, ledger, postsFor, restart, restartAll, sleep, untilWaiting } from "./helpers";

describe("spec.md failure tests", () => {
  it("1. killed right after post_invoice calls the ledger: posted exactly once", async () => {
    const before = (await ledger().report()).postCalls;
    await armCrash();
    await conversation("t1").submit("Pay invoice INV-1002", "op-1").catch(() => {});
    const done = await finish("t1", "op-1");
    expect(await postsFor("INV-1002")).toHaveLength(1);
    expect((await ledger().report()).postCalls - before).toBe(2); // the tool ran again, with the same key
    expect(done.text).toContain("already posted");
  });

  it("1b. killed before the ledger call: one post, one call", async () => {
    // The crash flag is checked after the call, so a crash before it is a restart mid-run.
    const before = (await ledger().report()).postCalls;
    await conversation("t1b").submit("Pay invoice INV-2102", "op-1b");
    await restart("t1b");
    await finish("t1b", "op-1b");
    expect(await postsFor("INV-2102")).toHaveLength(1);
    expect((await ledger().report()).postCalls - before).toBe(1);
  });

  it("2. restarted while waiting: still waiting, and the approval still works", async () => {
    await conversation("t2").submit("Pay invoice INV-1001", "op-2");
    const a = await untilWaiting("t2");
    await restartAll();
    expect((await conversation("t2").status()).approvals[0].status).toBe("waiting");
    expect((await answer(a.link, true)).result).toBe("delivered");
    await finish("t2", "op-2");
    expect((await postsFor("INV-1001")).length).toBeGreaterThanOrEqual(1);
  });

  it("3. rejected: the model gets the reviewer's reason as a result", async () => {
    await conversation("t3").submit("Pay invoice INV-1003", "op-3");
    const a = await untilWaiting("t3");
    await answer(a.link, false, "PO-780 is closed");
    const done = await finish("t3", "op-3");
    expect(done.text).toContain("rejected by ana.morales: PO-780 is closed");
    expect(await postsFor("INV-1003")).toHaveLength(0);
  });

  it("4. approved twice, or by the wrong person: posted at most once, wrong person refused", async () => {
    await conversation("t4").submit("Pay invoice INV-2111", "op-4");
    const a = await untilWaiting("t4");
    // A forged link for someone else: the signature does not match.
    const forged = a.link.replace(/token=[^.]+/, "token=" + btoa(JSON.stringify({ conversation: "t4", taskId: a.taskId, reviewer: "mallory", exp: 9e15, tokenId: "x" })).replace(/=+$/, ""));
    expect((await conversation("t4").approve(new URL(forged).searchParams.get("token"), true, "")).error).toBeTruthy();
    expect((await answer(a.link, true)).result).toBe("delivered");
    expect((await answer(a.link, true)).error).toBe("link already used");
    await finish("t4", "op-4");
    expect((await postsFor("INV-2111")).length).toBeLessThanOrEqual(1);
  });

  it("5. no answer in 3 days: no post, the invoice is flagged", async () => {
    const inv = "INV-2115";
    await conversation("t5").submit(`Pay invoice ${inv}`, "op-5");
    await untilWaiting("t5");
    await advance("t5", 3 * DAY + 60_000);
    const done = await finish("t5", "op-5");
    expect(done.text).toContain("flagged for a person");
    expect((await conversation("t5").status()).approvals[0].status).toContain("flagged");
    expect(await postsFor(inv)).toHaveLength(0);
  });

  it("6. two messages at once: one after the other; a repeated operation ID is refused", async () => {
    const c = conversation("t6");
    const [a, b] = await Promise.all([c.submit("Pay invoice INV-2101", "op-6a"), c.submit("Pay invoice INV-2103", "op-6b")]);
    expect(a.accepted && b.accepted).toBe(true);
    expect((await conversation("t6").submit("Pay invoice INV-2101", "op-6a")).accepted).toBe(false);
    await finish("t6", "op-6a");
    await finish("t6", "op-6b");
    expect(await postsFor("INV-2101")).toHaveLength(1);
  });

  it("7. every test runs from recorded answers, without an API key", () => {
    expect((env as any).ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.MODEL === "haiku" || env.MODEL === "economy").toBe(true);
  });

  it("Step 5: a post carries the release the conversation started on", async () => {
    await conversation("t8").submit("Pay invoice INV-2104", "op-8");
    await finish("t8", "op-8");
    const [p] = await postsFor("INV-2104");
    expect(p.release).toBe("33.1");
  });
});
