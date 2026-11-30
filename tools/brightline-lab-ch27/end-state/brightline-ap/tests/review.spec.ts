// The review's check (Lab 26, Task 1). No model, no network, no key. The three fixtures in
// tests/fixtures/review/ were made by script from the lab's data: see that folder's README.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkReview, readReview, reviewRows, toolResults, type SessionEvent } from "../src/hosted/check-triage.ts";
import { citesPolicyLine } from "../src/rules/cites.ts";
import { parseTrace, toSessionEvents } from "../src/loop/session-trace.js";
import { firstMessage, readSession, runSession, traceText } from "../src/loop/session.js";
import { CONFIG, runTool, scriptedClient, twoInvoiceRun } from "./session-helpers.js";

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/review/${name}.json`, "utf8")) as SessionEvent[];
const lastText = (events: SessionEvent[]) => ((events.filter((e) => e.type === "agent.message").at(-1)!.content as { text: string }[])[0].text);
const withReview = (events: SessionEvent[], change: (review: { invoice: string; decision: string; reason: string }[]) => unknown): SessionEvent[] =>
  [...events.filter((e) => e.type !== "agent.message"), { type: "agent.message", content: [{ type: "text", text: JSON.stringify({ review: change(readReview(events)!) }) }] }];

describe("the review's check, from three fixtures (Task 1)", () => {
  it("passes a review with an entry for every open invoice and a returned policy line on every problem", () => {
    const events = fixture("passes");
    expect(checkReview(events)).toEqual([]);
    expect(toolResults(events).invoices.size).toBe(20);
    expect(reviewRows(events)!.filter((r) => r.decision === "problem")).toHaveLength(7);
  });
  it("fails a problem invoice that has no policy line, and names it in one line", () => {
    expect(checkReview(fixture("problem-without-line"))).toEqual(["INV-8342: it is called a problem, and its reason has no policy line written (file.md:N)."]);
  });
  it("fails a policy line that search_policy never returned in the run", () => {
    expect(checkReview(fixture("line-not-returned"))).toEqual(["INV-8340: its policy line docs/policies/payments.md:2 was not returned by search_policy in this run."]);
  });
});

describe("what the older check misses", () => {
  it("citesPolicyLine() passes a review in which one problem has no line", () => {
    const events = fixture("problem-without-line");
    expect(citesPolicyLine(lastText(events))).toBe(true); // one citation anywhere is enough for it
    expect(checkReview(events)).toHaveLength(1);
  });
});

describe("the review's check, on reviews these tests build", () => {
  const passes = fixture("passes");
  it("fails an open invoice with no entry", () => {
    expect(checkReview(withReview(passes, (r) => r.filter((e) => e.invoice !== "INV-8301")))).toEqual(["INV-8301: it is an open invoice, and the review has no entry for it."]);
  });
  it("gives one line for each invoice, even when two things are wrong with it", () => {
    const failures = checkReview(withReview(passes, (r) => r.map((e) => (e.invoice === "INV-8316" ? { ...e, decision: "problem", reason: "Held (po-matching.md:99) and (docs/policies/payments.md:2)." } : e))));
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("po-matching.md:99");
    expect(failures[0]).toContain("payments.md:2");
  });
  it("does not ask an ok invoice, or one marked needs_review, for a policy line", () => {
    expect(checkReview(withReview(passes, (r) => r.map((e) => (e.invoice === "INV-8301" ? { ...e, decision: "needs_review", reason: "No branch covers this vendor." } : e))))).toEqual([]);
  });
  it("accepts a line with or without the file's folder", () => {
    expect(checkReview(withReview(passes, (r) => r.map((e) => ({ ...e, reason: e.reason.replace("docs/policies/", "") }))))).toEqual([]);
  });
  it("fails a last message with no review as JSON", () => {
    expect(checkReview(passes.filter((e) => e.type !== "agent.message"))[0]).toContain("no review as JSON");
  });
});

describe("the review's check on a run of your own loop, read from its trace", () => {
  const run = async (reasons: [string, string]) => {
    const { client } = scriptedClient(twoInvoiceRun({ reasons }));
    const session = readSession("sessions/month-end.md");
    const r = await runSession({ client, config: CONFIG, instructions: "x", request: session.request, firstMessage: firstMessage(CONFIG.today, session), runTool });
    return toSessionEvents(parseTrace(traceText(r.lines))) as SessionEvent[];
  };
  it("passes when the problem carries a line the run's search returned", async () => {
    expect(checkReview(await run(["It has no purchase order (docs/policies/po-matching.md:9).", "It matches."]))).toEqual([]);
  });
  it("fails when the problem has a reason and no line", async () => {
    expect(checkReview(await run(["It has no purchase order.", "It matches."]))).toEqual(["INV-8316: it is called a problem, and its reason has no policy line written (file.md:N)."]);
  });
});
