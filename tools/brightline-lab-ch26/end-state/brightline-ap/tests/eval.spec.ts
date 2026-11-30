// The suite's checks by code, its threshold and its gate (Lab 24, Tasks 2 to 6). No model, no network, no key.
import { describe, expect, it } from "vitest";
import { loadGolden, type QuestionLabel } from "../src/eval/golden.ts";
import { formatReport, loadRun, markExtraction, markFor, markQuestion, NotRecorded, runSuite } from "../src/eval/run.ts";
import type { Threshold } from "../src/eval/golden.ts";
import type { InvoiceFields } from "../src/extract/invoice-fields.ts";
import { builtRun, totalReadAsSubtotal } from "./eval-helpers.ts";

const golden = loadGolden();
// Lab 25, Task 2 took the known failure out of the threshold file. These tests still prove what a named case
// does, so they use a threshold of their own, as Lab 24's file was: every case but x14, the case it names.
const RED = "x14";
const threshold: Threshold = { pass: golden.cases.length - 1, of: golden.cases.length, allowedToFail: [RED] };
const redLabel = golden.labels.get(RED) as InvoiceFields;
const approver = golden.cases.find((c) => c.kind === "question" && c.question === "Who approves a $12,000.00 invoice?")!;
const approverLabel = golden.labels.get(approver.id) as QuestionLabel;
const INCORRECT = JSON.stringify({ explanation: "It puts the approval after payment. The label says before payment.", verdict: "incorrect" });

function withRed() {
  const run = builtRun(golden);
  run.extractions.set(RED, totalReadAsSubtotal(redLabel));
  return run;
}

describe("the checks by code (Task 2)", () => {
  it("passes an extraction whose every field equals Ana's value", () => {
    expect(markExtraction(redLabel, { reply: JSON.stringify(redLabel) })).toMatchObject({ pass: true, problems: [] });
  });
  it("fails a total read as the subtotal as needs_review: the shape passes, and Lab 25's total check stops it", () => {
    const mark = markExtraction(redLabel, totalReadAsSubtotal(redLabel));
    expect(mark.pass).toBe(false);
    expect(mark.problems).toEqual([`needs_review: The total does not add up: amountCents is ${redLabel.subtotalCents}, but subtotalCents plus taxCents is ${redLabel.amountCents}.`]);
  });
  it("fails a field that is not Ana's value, when the code accepted the answer", () => {
    const mark = markExtraction(redLabel, { reply: JSON.stringify({ ...redLabel, invoiceDate: "2027-03-06" }) });
    expect(mark.fields).toBeDefined();
    expect(mark.problems).toEqual([`invoiceDate is "2027-03-06", and Ana's value is "${redLabel.invoiceDate}"`]);
  });
  it("fails a reply the schema refuses, as needs_review", () => {
    const reply = JSON.stringify({ ...redLabel, terms: "Net 30 days" });
    expect(markExtraction(redLabel, { reply }).problems[0]).toMatch(/^needs_review: .*terms must be one of the known terms/);
  });
  it("passes an answer that cites her line and contains her words", () => {
    expect(markQuestion(approverLabel, "The controller approves it, before payment (docs/policies/ap-triage-rules.md:8).").pass).toBe(true);
  });
  it("passes the same line and word with the steps in the wrong order: code does not check order", () => {
    expect(markQuestion(approverLabel, "The controller, after payment (ap-triage-rules.md:8).").pass).toBe(true);
  });
  it("fails an answer with another line, or without her word", () => {
    expect(markQuestion(approverLabel, "The controller, before payment (ap-triage-rules.md:9).").problems).toEqual(["does not cite ap-triage-rules.md:8"]);
    expect(markQuestion(approverLabel, "The CFO signs it (ap-triage-rules.md:8).").problems).toEqual(['does not contain "controller"']);
  });
  it("fails a policy citation where her label says the policies do not say", () => {
    const none = golden.cases.find((c) => (golden.labels.get(c.id) as QuestionLabel).line === null)!;
    const label = golden.labels.get(none.id) as QuestionLabel;
    expect(markQuestion(label, "The policies do not say.").pass).toBe(true);
    expect(markQuestion(label, "It is sunny (po-matching.md:5).").pass).toBe(false);
  });
});

describe("the threshold (Task 2)", () => {
  it("passes at one below the count, only because the failing case is the one the file names", () => {
    const r = runSuite(golden, threshold, [], withRed(), null);
    expect([r.codePassed, r.cases.length, r.codeOk, r.notAllowed]).toEqual([threshold.pass, threshold.of, true, []]);
    expect(formatReport(r)).toContain(`${RED} (INV-8317), allowed by the threshold file`);
    expect(r.green).toBe(true);
  });
  it("fails with one more wrong field in another case", () => {
    const run = withRed();
    const other = golden.cases.find((c) => c.kind === "extraction" && c.id !== RED)!;
    run.extractions.set(other.id, { reply: JSON.stringify({ ...(golden.labels.get(other.id) as InvoiceFields), invoiceDate: "2027-01-01" }) });
    const r = runSuite(golden, threshold, [], run, null);
    expect([r.codeOk, r.green, r.notAllowed]).toEqual([false, false, [other.id]]);
  });
  it("fails at the same count when the failing case is not the named one", () => {
    const run = builtRun(golden);
    run.answers.set(approver.id, { answer: "Ask the manager." });
    const r = runSuite(golden, threshold, [], run, null);
    expect([r.codePassed, r.codeOk, r.notAllowed]).toEqual([threshold.pass, false, [approver.id]]);
  });
  it("fails when the set and the threshold file disagree about the number of cases", () => {
    expect(runSuite(golden, { ...threshold, of: threshold.of - 1, pass: threshold.pass - 1 }, [], withRed(), null).codeOk).toBe(false);
  });
});

describe("the judge's mark and Ana's (Tasks 3 and 5)", () => {
  const flagged = (commit: string | null = "abc1234") => {
    const run = withRed();
    run.manifest.commit = commit;
    run.answers.set(approver.id, { answer: "The controller, after payment (ap-triage-rules.md:8)." });
    run.verdicts.set(approver.id, { reply: INCORRECT });
    return run;
  };
  it("stays red while a flagged answer has no mark from Ana, though code passed it", () => {
    const r = runSuite(golden, threshold, [], flagged(), null);
    expect([r.codeOk, r.green, r.waiting.map((c) => c.id)]).toEqual([true, false, [approver.id]]);
    expect(formatReport(r)).toContain("RED: an answer waits for Ana's mark");
  });
  it("fails on her fail, and passes on her pass, for that case at that commit", () => {
    const mark = (m: "pass" | "fail") => [{ case: approver.id, commit: "abc1234", mark: m, failure: m === "fail" ? "hallucination" : "", reason: "" }];
    const failed = runSuite(golden, threshold, mark("fail"), flagged(), null);
    expect([failed.green, failed.waiting, failed.anaFailed.map((c) => c.id)]).toEqual([false, [], [approver.id]]);
    expect(runSuite(golden, threshold, mark("pass"), flagged(), null).green).toBe(true);
  });
  it("does not let a mark on one commit's answer decide another commit's answer", () => {
    const old = [{ case: approver.id, commit: "abc1234", mark: "pass" as const, failure: "", reason: "" }];
    expect(markFor(old, approver.id, { commit: "def5678", name: "live" })).toBeUndefined();
    expect(runSuite(golden, threshold, old, flagged("def5678"), null).waiting).toHaveLength(1);
  });
  it("reads a reply that does not parse as unknown, which waits for Ana like an incorrect", () => {
    const run = withRed();
    run.verdicts.set(approver.id, { reply: '{"verdict": "Correct"}' });
    const r = runSuite(golden, threshold, [], run, null);
    expect([r.judged.unknown, r.green]).toEqual([1, false]);
  });
  it("never sends an extraction to the judge", () => {
    const r = runSuite(golden, threshold, [], withRed(), null);
    expect(r.cases.filter((c) => c.kind === "extraction").every((c) => c.judge === undefined && c.markedBy === "code")).toBe(true);
    expect(r.judged.correct).toBe(golden.cases.filter((c) => c.kind === "question").length);
  });
  it("prints the held-out agreement beside the judge's numbers, as counts, or says it was not measured", () => {
    const not = formatReport(runSuite(golden, threshold, [], withRed(), null));
    expect(not).toContain("not measured yet");
    const a = { judge_model: "a-judge", rubric_commit: "abc1234", answers: 10, agreed: 9, passes: { agreed: 6, of: 6 }, fails: { agreed: 3, of: 4 } };
    expect(formatReport(runSuite(golden, threshold, [], withRed(), a))).toContain("Judge agreed with Ana on 9 of her 10 held-out answers: 6 of 6 passes, 3 of 4 fails");
  });
});

describe("the threshold file after Lab 25, Task 2", () => {
  it("asks for every case, and names none", () => {
    expect(golden.threshold).toEqual({ pass: golden.cases.length, of: golden.cases.length, allowedToFail: [] });
    expect(runSuite(golden, golden.threshold, [], builtRun(golden), null).green).toBe(true);
    const r = runSuite(golden, golden.threshold, [], withRed(), null);
    expect([r.codeOk, r.notAllowed]).toEqual([false, [RED]]);
  });
});

describe("replay", () => {
  it("says so, and marks nothing, when the run folder holds no recorded run", () => {
    // TODO(run): when tests/fixtures/eval is recorded, replace this test with one that replays it:
    // 42 of 42 by code, each extraction a two-request exchange through the three gates.
    expect(() => loadRun("tests/fixtures/eval")).toThrow(NotRecorded);
  });
});
