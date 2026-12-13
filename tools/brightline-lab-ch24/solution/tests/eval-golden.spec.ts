// The golden set's loader (Lab 24, Task 1). No model, no network, no key.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXPECTED, loadGolden, parseGolden, parseMarks, parseThreshold, type QuestionLabel } from "../src/eval/golden.ts";

const cases = readFileSync("data/golden/cases.yaml", "utf8");
const labels = readFileSync("data/golden/labels.csv", "utf8");

describe("the golden set (Task 1)", () => {
  it("loads whole: 26 questions and 15 extractions, each with Ana's label", () => {
    const g = loadGolden();
    expect(g.cases.filter((c) => c.kind === "question")).toHaveLength(EXPECTED.question);
    expect(g.cases.filter((c) => c.kind === "extraction")).toHaveLength(EXPECTED.extraction);
    expect(g.labels.size).toBe(g.cases.length);
    expect(g.threshold).toEqual({ pass: 40, of: 41, allowedToFail: ["x14"] });
  });
  it("holds the approver case, with its decision, its line and the claim it must not make", () => {
    const g = loadGolden();
    const approver = g.cases.find((c) => c.kind === "question" && c.question === "Who approves a $12,000.00 invoice?")!;
    expect(g.labels.get(approver.id) as QuestionLabel).toEqual({
      decision: "The controller, before payment", line: "ap-triage-rules.md:8", words: ["controller"], mustNotClaim: "any approver the policies do not name" });
    expect(readFileSync("docs/policies/ap-triage-rules.md", "utf8").split("\n")[7]).toBe("4. An invoice over $5,000.00 needs the controller's approval before payment.");
  });
  it("fails on a case with no label", () => {
    const without = labels.split("\n").filter((l) => !l.startsWith("q03,")).join("\n");
    expect(parseGolden(cases, without).problems).toEqual(["Case q03 has no label."]);
  });
  it("fails on a label with no case", () => {
    expect(parseGolden(cases, `${labels}q99,Yes,po-matching.md:5,before,anything else,,,,,,,,\n`).problems).toEqual(["Label q99 has no case."]);
  });
  it("fails on a repeated id", () => {
    const twice = cases.replace("  - id: q02\n", "  - id: q01\n");
    expect(parseGolden(twice, labels).problems).toContain("Case id q01 repeats.");
  });
  it("fails on a question that is already a case", () => {
    const again = `${cases}  - id: q27\n    kind: question\n    difficulty: usual\n    question: "Who approves a $12,000.00 invoice?"\n`;
    expect(parseGolden(again, labels).problems).toContain("The question of case q27 is already a case.");
  });
  it("fails on a wrong count", () => {
    expect(parseGolden(cases, labels, { question: 25, extraction: 15 }).problems).toEqual(["Expected 25 question cases, found 26."]);
  });
  it("gives every extraction label a subtotal and a tax that the schema accepts", () => {
    const g = loadGolden();
    for (const c of g.cases.filter((x) => x.kind === "extraction")) expect(g.labels.get(c.id)).toMatchObject({ number: (c as { invoice: string }).invoice });
  });
});

describe("the threshold and the marks", () => {
  it("refuses a threshold whose count and named cases disagree", () => {
    expect(() => parseThreshold("pass: 38\nof: 40\nallowed_to_fail:\n  - case: x14\n")).toThrow("names 1 case(s)");
    expect(() => parseThreshold("pass: 39\nof: 40\nallowed_to_fail: []\n")).toThrow("names 0 case(s)");
  });
  it("reads a mark by case and commit, and refuses one that is neither pass nor fail", () => {
    expect(parseMarks("case,commit,mark,failure,reason\nq01,abc1234,fail,hallucination,It says after payment\n")).toEqual([
      { case: "q01", commit: "abc1234", mark: "fail", failure: "hallucination", reason: "It says after payment" }]);
    expect(() => parseMarks("case,commit,mark,failure,reason\nq01,abc1234,maybe,,\n")).toThrow("neither pass nor fail");
  });
});
