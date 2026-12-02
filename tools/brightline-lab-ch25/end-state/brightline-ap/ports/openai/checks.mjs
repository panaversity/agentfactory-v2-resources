// The port's checks by code, and how its judge's reply is mapped (Lab 24, Task 7).
//
// byCode is the suite's own check, called from Promptfoo: each extracted field against Ana's value, and for a
// question, her line and her words. It imports src/eval/run.ts, so there is one copy of each rule.
import { loadGolden } from "../../src/eval/golden.ts";
import { markExtraction, markQuestion } from "../../src/eval/run.ts";

let golden;

/** A Promptfoo javascript assertion: (output, context) => { pass, score, reason }. */
export function byCode(output, context) {
  golden ??= loadGolden(".");
  const { case: id, kind } = context.vars;
  const label = golden.labels.get(id);
  const mark = kind === "extraction" ? markExtraction(label, { reply: String(output) }) : markQuestion(label, String(output));
  return { pass: mark.pass, score: mark.pass ? 1 : 0, reason: mark.pass ? "marked by code: pass" : `marked by code: ${mark.problems.join("; ")}` };
}

/** What Promptfoo's `llm-rubric` returns is `reason`, `score` and `pass`: it has no "unknown".
 *  The suite's three verdicts are mapped from it like this, and never the other way round:
 *    pass is true, with a score of 1     correct
 *    pass is false, with a score of 0    incorrect
 *    anything else                       unknown: a part score, a missing field, or a reply that did not parse
 *  An unknown waits for Ana, as it does in the suite. */
export function mapRubricResult(result) {
  if (result && typeof result.reason === "string" && result.reason.trim()) {
    if (result.pass === true && result.score === 1) return { explanation: result.reason, verdict: "correct" };
    if (result.pass === false && result.score === 0) return { explanation: result.reason, verdict: "incorrect" };
  }
  return { explanation: "Promptfoo's judge did not return a plain pass or fail with a reason.", verdict: "unknown" };
}
