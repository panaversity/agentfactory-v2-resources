// The port's checks by code give the suite's marks, and its judge's reply maps to the suite's three verdicts
// (Lab 24, Task 7). Run from brightline-ap/: npm run test:promptfoo. No model, no network, no key.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadGolden } from "../../src/eval/golden.ts";
import { markExtraction, markQuestion } from "../../src/eval/run.ts";
import { byCode, mapRubricResult } from "./checks.mjs";
import tests from "./tests.mjs";

const golden = loadGolden(".");

test("the test cases are the golden set's, one each, unchanged", () => {
  const made = tests();
  assert.equal(made.length, golden.cases.length);
  assert.deepEqual(made.map((t) => t.vars.case), golden.cases.map((c) => c.id));
  for (const t of made) assert.equal(t.assert.some((a) => a.type === "llm-rubric"), t.vars.kind === "question"); // the judge never marks an extraction
});

test("a mark by code here is the suite's mark, on a right answer and on a wrong one", () => {
  for (const c of golden.cases) {
    const label = golden.labels.get(c.id);
    const outputs = c.kind === "extraction"
      ? [JSON.stringify(label), JSON.stringify({ ...label, amountCents: label.subtotalCents }), "not JSON"]
      : [`${label.decision} ${label.words.join(" ")} (${label.line ?? "no line"})`, "Ask the manager (po-matching.md:1)."];
    for (const output of outputs) {
      const suite = c.kind === "extraction" ? markExtraction(label, { reply: output }) : markQuestion(label, output);
      assert.equal(byCode(output, { vars: { case: c.id, kind: c.kind } }).pass, suite.pass, `${c.id}: ${output}`);
    }
  }
});

test("Promptfoo's reason, score and pass map to correct, incorrect and unknown", () => {
  assert.equal(mapRubricResult({ pass: true, score: 1, reason: "It says before payment." }).verdict, "correct");
  assert.equal(mapRubricResult({ pass: false, score: 0, reason: "It says after payment." }).verdict, "incorrect");
  for (const odd of [{ pass: true, score: 0.5, reason: "Partly." }, { pass: true, score: 1 }, { pass: "yes", score: 1, reason: "x" }, undefined])
    assert.equal(mapRubricResult(odd).verdict, "unknown");
});
