// Promptfoo's test cases, made from the golden set, unchanged (Lab 24, Task 7).
// Run from brightline-ap/. It reads data/golden/cases.yaml and data/golden/labels.csv through the suite's own
// loader, so a case or a label is never copied into this folder.
import { readFileSync } from "node:fs";
import { loadGolden } from "../../src/eval/golden.ts";
import { RUBRIC_FILE } from "../../src/eval/judge.ts";

export default function tests() {
  const golden = loadGolden(".");
  const rubric = readFileSync(RUBRIC_FILE, "utf8");
  return golden.cases.map((c) => {
    const byCode = { type: "javascript", value: "file://checks.mjs:byCode" };
    if (c.kind === "extraction") {
      return { description: `${c.id} ${c.invoice}`, vars: { case: c.id, kind: c.kind, input: readFileSync(c.document, "utf8") }, assert: [byCode] };
    }
    const l = golden.labels.get(c.id);
    // The judge is given the question, Ana's label, the answer and the rubric, as the suite's own judge is.
    const label = `Decision: ${l.decision}\nLine it must cite: ${l.line ?? "none: the policies do not say"}\nWords it must contain: ${l.words.join(", ") || "none"}\nClaim it must not make: ${l.mustNotClaim}`;
    return {
      description: `${c.id} ${c.question}`,
      vars: { case: c.id, kind: c.kind, input: c.question },
      assert: [byCode, { type: "llm-rubric", value: `${rubric.trim()}\n\nThe question:\n${c.question}\n\nThe expert's label:\n${label}` }],
    };
  });
}
