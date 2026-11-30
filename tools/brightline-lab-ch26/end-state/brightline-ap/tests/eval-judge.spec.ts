// The judge's parser, its start check and its agreement counts (Lab 24, Tasks 3 and 4). No model, no network, no key.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadGolden, type QuestionLabel } from "../src/eval/golden.ts";
import { agreement, agreementLine, judgeAnswer, judgeModel, judgeRequest, parseVerdict } from "../src/eval/judge.ts";

const bad = (name: string) => readFileSync(`tests/fixtures/judge/bad-replies/${name}`, "utf8");

describe("the judge's reply, parsed strictly (Task 3)", () => {
  it("reads exactly two fields and one of three verdicts", () => {
    expect(parseVerdict('{"explanation": "It says before payment.", "verdict": "correct"}')).toEqual({ explanation: "It says before payment.", verdict: "correct" });
  });
  it.each(["missing-field.json", "fourth-verdict.json", "plain-text.txt"])("reads the bad reply %s as unknown", (name) => {
    expect(parseVerdict(bad(name)).verdict).toBe("unknown");
  });
  it.each([
    '{"verdict": "Correct"}',
    '{"explanation": "Fine.", "verdict": "Correct"}',
    '{"explanation": "Fine.", "verdict": "correct", "reasoning": "It names the controller."}',
    '{"explanation": "", "verdict": "correct"}',
    '```json\n{"explanation": "Fine.", "verdict": "correct"}\n```',
    "[]",
  ])("reads %s as unknown, never as a pass", (reply) => {
    expect(parseVerdict(reply).verdict).toBe("unknown");
  });
  it("reads a missing verdict as unknown", () => {
    expect(parseVerdict(undefined).verdict).toBe("unknown");
  });
});

describe("the judge's model (Task 3)", () => {
  it("fails at start when it is not set, or is the worker's", () => {
    expect(() => judgeModel({}, "claude-sonnet-5-5")).toThrow("is not set");
    expect(() => judgeModel({ model: " " }, "claude-sonnet-5-5")).toThrow("is not set");
    expect(() => judgeModel({ model: "claude-sonnet-5-5" }, "claude-sonnet-5-5")).toThrow("is the worker's model");
  });
  it("is set in the settings file, and is not the worker's", () => {
    const worker = JSON.parse(readFileSync("src/sdk/config.json", "utf8")).models.claude;
    expect(judgeModel(JSON.parse(readFileSync("src/eval/judge.config.json", "utf8")), worker)).not.toBe(worker);
  });
});

describe("what the judge is sent, and what comes back", () => {
  const golden = loadGolden();
  const label = golden.labels.get("q01") as QuestionLabel;
  const input = { question: "Who approves a $12,000.00 invoice?", label, answer: "The controller, after payment (ap-triage-rules.md:8).", rubric: "Mark the order of steps." };
  it("gets the question, Ana's label, the answer and the rubric, and no field named reasoning", () => {
    const request = judgeRequest(input, "a-judge");
    const text = request.messages[0].content;
    for (const part of ["Who approves a $12,000.00 invoice?", "The controller, before payment", "ap-triage-rules.md:8", "after payment", "Mark the order of steps."]) expect(text).toContain(part);
    expect(JSON.stringify(request)).not.toMatch(/reasoning/);
    expect(request.model).toBe("a-judge");
  });
  it("makes one call for one answer, and keeps the reply as it came back", async () => {
    const calls: unknown[] = [];
    const reply = '{"explanation": "It puts the approval after payment.", "verdict": "incorrect"}';
    const client = { messages: { create: async (p: unknown) => { calls.push(p); return { content: [{ type: "text", text: reply }], stop_reason: "end_turn" }; } } };
    expect(await judgeAnswer(client, input, "a-judge")).toEqual({ verdict: { explanation: "It puts the approval after payment.", verdict: "incorrect" }, reply });
    expect(calls).toHaveLength(1);
  });
});

describe("agreement with Ana, as counts (Task 4)", () => {
  const v = (verdict: "correct" | "incorrect" | "unknown") => ({ explanation: "x", verdict });
  // Ten made-up marks, to test the counting. They are not Ana's marks, and not a result.
  const marked = [
    ...Array.from({ length: 6 }, (_, i) => ({ case: `p${i}`, mark: "pass" as const, failure: "" })),
    { case: "f0", mark: "fail" as const, failure: "hallucination" }, { case: "f1", mark: "fail" as const, failure: "hallucination" },
    { case: "f2", mark: "fail" as const, failure: "under-acting" }, { case: "f3", mark: "fail" as const, failure: "format drift" },
  ];
  it("counts her passes and her fails apart, and her fails by failure name", () => {
    const a = agreement(marked, [...Array.from({ length: 6 }, () => v("correct")), v("incorrect"), v("incorrect"), v("incorrect"), v("correct")]);
    expect(agreementLine(a)).toBe("agreed with Ana on 9 of her 10 held-out answers: 6 of 6 passes, 3 of 4 fails");
    expect(a.byFailure).toEqual({ hallucination: { agreed: 2, of: 2 }, "under-acting": { agreed: 1, of: 1 }, "format drift": { agreed: 0, of: 1 } });
    expect(a.disagreements.map((d) => d.case)).toEqual(["f3"]);
  });
  it("counts an unknown as agreeing with neither a pass nor a fail", () => {
    const a = agreement(marked.slice(5, 7), [v("unknown"), v("unknown")]);
    expect([a.agreed, a.disagreements.length]).toEqual([0, 2]);
  });
  it("shows why one number hides a judge that says correct to everything", () => {
    const a = agreement(marked, marked.map(() => v("correct")));
    expect(agreementLine(a)).toBe("agreed with Ana on 6 of her 10 held-out answers: 6 of 6 passes, 0 of 4 fails");
  });
});
