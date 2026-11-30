// Lab 36 answer key, Step 6: a typed tool from the procedure proposal, tested from its evidence.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import { candidatesOf, dreamAndEvaluate, evaluate, learningWorker, sql, USERS } from "./learning-helpers";
import { extractAcmeFooterPo, NOT_THIS_LAYOUT } from "../src/tools/extract-acme-footer-po";
import { INVOICE_TEXTS, MONTH } from "../src/learning-fixtures";
import { approve, hashOf, releaseOf, startCanary } from "../src/evolution";
import { applyRelease } from "../src/replay";

describe("Step 6: extract_acme_footer_po", () => {
  const evidence = MONTH.records.filter((r) => r.layout === "acme-footer");

  it("reads the PO from every one of the 180 evidence invoices", () => {
    expect(evidence).toHaveLength(180);
    for (const r of evidence) expect(extractAcmeFooterPo(INVOICE_TEXTS[r.invoice])).toBe(r.po);
  });

  it("says 'not this layout' for the exceptions dreaming listed, and for other suppliers", () => {
    expect(extractAcmeFooterPo(INVOICE_TEXTS["INV-A2950"])).toBe(NOT_THIS_LAYOUT);   // a credit note
    expect(extractAcmeFooterPo(INVOICE_TEXTS["INV-A2951"])).toBe(NOT_THIS_LAYOUT);   // the 2025 template
    const other = MONTH.records.find((r) => r.supplier === "Delta Packaging")!;
    expect(extractAcmeFooterPo(INVOICE_TEXTS[other.invoice])).toBe(NOT_THIS_LAYOUT);
  });

  it("calls no model: the source has no model, router or fetch in it", async () => {
    const src = String(extractAcmeFooterPo);
    expect(src).not.toMatch(/fetch|route|model|harness/i);
  });
});

describe("Step 6: the tool goes through the same states", () => {
  const W = "ap-acme-tool";
  beforeAll(async () => { await learningWorker(W); await dreamAndEvaluate(W, "dream-tool"); });

  it("a tool candidate is evaluated by code, approved by a person, and listed in the release", async () => {
    const proc = (await candidatesOf(W))["proc-acme-footer"];
    // A person decided it is worth building; Claude Code built it. The tool is proposed as its own candidate, by that person.
    const body = { ref: "tool-acme-footer-po", tool: "acme-footer-po", version: 1, procedure: proc.id, proposedFor: [],
      tests: [{ invoice: "INV-A3001", expect: MONTH.records[0].po }, { invoice: "INV-A2952", expect: "PO-6952" },
              { invoice: "INV-A2950", expect: NOT_THIS_LAYOUT }, { invoice: "INV-A2951", expect: NOT_THIS_LAYOUT }] };
    await sql(`insert into candidates (id, tenant_id, worker_id, kind, body, hash, author_model, evidence, run_id, safety, state)
      values ('tool-acme-footer-po.v1', 'acme', $1, 'tool', $2, $3, 'person:ana@acme.example', $4, 'manual', 0, 'proposed')`,
      [W, JSON.stringify(body), await hashOf(body), JSON.stringify(proc.evidence ? JSON.parse(String((await sql(`select evidence from candidates where id = $1`, [proc.id]))[0].evidence)) : [])]);
    const out: any = await evaluate(W, "tool-acme-footer-po.v1");
    expect(out.decision).toBe("validated");
    const { approvalId } = await approve(env, "tool-acme-footer-po.v1", USERS.acmeManager);
    const r = await startCanary(env, approvalId);
    expect((await releaseOf(env, r.release)).tools).toEqual({ "acme-footer-po": 1 });
  });

  it("the worker uses it for that layout and reasons as before for the rest", async () => {
    const m = { release: "x", worker: W, contract: "c", memories: [], tools: { "acme-footer-po": 1 }, routes: "r", processes: {} };
    const footer = applyRelease(MONTH.records[0], m);
    const delta = applyRelease(MONTH.records.find((r) => r.supplier === "Delta Packaging"), m);
    expect(footer.usedTool).toBe(true);
    expect(footer.costUsd).toBeCloseTo(0.0049 - 0.0012, 6);
    expect(delta.usedTool).toBe(false);
    expect(delta.costUsd).toBe(0.0049);
  });
});
