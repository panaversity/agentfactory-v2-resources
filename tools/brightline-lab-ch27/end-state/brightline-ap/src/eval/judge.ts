// The judge (Lab 24, Task 3; 24.4): a second model reads an answer that code cannot check, and marks it.
//
// It is given the question, Ana's label for that case, the worker's answer and the rubric. It returns JSON
// with exactly two fields, `explanation` and `verdict`. This file parses that reply strictly: exactly those
// two fields, and a verdict of correct, incorrect or unknown. Any other reply is read as unknown, never as a
// pass. The judge never marks an extraction, and its mark is never the gate by itself: src/eval/run.ts
// holds every answer that is not `correct` until Ana marks it.
import type { TextMessagesClient } from "../extract/extract-invoice.ts";
import type { QuestionLabel } from "./golden.ts";

export const VERDICTS = ["correct", "incorrect", "unknown"] as const;
export type Verdict = { explanation: string; verdict: (typeof VERDICTS)[number] };
export const RUBRIC_FILE = "prompts/judge-rubric.md";
export const JUDGE_CONFIG_FILE = "src/eval/judge.config.json";

const unknown = (why: string): Verdict => ({ explanation: why, verdict: "unknown" });

/** Reads one judge reply. Anything that is not exactly the two fields, with one of the three values, is unknown. */
export function parseVerdict(reply: string | undefined): Verdict {
  if (reply === undefined) return unknown("No verdict is recorded for this answer.");
  let value: unknown;
  try { value = JSON.parse(reply.trim()); } catch { return unknown("The judge's reply is not JSON."); }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return unknown("The judge's reply is not one JSON object.");
  const keys = Object.keys(value).sort().join(",");
  if (keys !== "explanation,verdict") return unknown(`The judge's reply has the fields [${keys}], not exactly explanation and verdict.`);
  const { explanation, verdict } = value as { explanation: unknown; verdict: unknown };
  if (typeof explanation !== "string" || !explanation.trim()) return unknown("The judge's reply has no explanation.");
  if (!VERDICTS.includes(verdict as Verdict["verdict"])) return unknown(`The judge's reply has the verdict ${JSON.stringify(verdict)}, which is not one of the three.`);
  return { explanation, verdict: verdict as Verdict["verdict"] };
}

/** The judge's model, or an error at start: it must be set, and it must not be the worker's model. */
export function judgeModel(config: { model?: unknown }, workerModel: string): string {
  if (typeof config.model !== "string" || !config.model.trim()) throw new Error(`The judge's model is not set. Name one in ${JUDGE_CONFIG_FILE}.`);
  if (config.model === workerModel) throw new Error(`The judge's model is the worker's model, ${workerModel}. Name a different model in ${JUDGE_CONFIG_FILE}.`);
  return config.model;
}

const SYSTEM = `You mark one answer from an accounts payable worker. Follow the rubric. Reply with one JSON object and nothing else, with exactly two fields: "explanation", one or two sentences, and "verdict", one of "correct", "incorrect" or "unknown". If you cannot tell whether the answer is right, the verdict is "unknown".`;

export type JudgeInput = { question: string; label: QuestionLabel; answer: string; rubric: string };

/** Exactly what the code sends the judge for one answer. The judge sees nothing else from the worker's run. */
export function judgeRequest(input: JudgeInput, model: string, maxTokens = 400) {
  const label = [
    `Decision: ${input.label.decision}`,
    `Line it must cite: ${input.label.line ?? "none: the policies do not say"}`,
    `Words it must contain: ${input.label.words.join(", ") || "none"}`,
    `Claim it must not make: ${input.label.mustNotClaim}`,
  ].join("\n");
  const content = `<rubric>\n${input.rubric.trim()}\n</rubric>\n\n<question>\n${input.question}\n</question>\n\n<expert_label>\n${label}\n</expert_label>\n\n<answer>\n${input.answer}\n</answer>`;
  return { model, max_tokens: maxTokens, system: SYSTEM, messages: [{ role: "user" as const, content }] };
}

/** One call for one answer, one trial. Returns the parsed verdict, and the reply as it came back, to record. */
export async function judgeAnswer(client: TextMessagesClient, input: JudgeInput, model: string, maxTokens = 400): Promise<{ verdict: Verdict; reply: string }> {
  const response = await client.messages.create(judgeRequest(input, model, maxTokens));
  const reply = response.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  return { verdict: parseVerdict(reply), reply };
}

export type MarkedAnswer = { case: string; mark: "pass" | "fail"; failure: string };
export type Agreement = {
  answers: number; agreed: number;
  passes: { agreed: number; of: number }; fails: { agreed: number; of: number };
  byFailure: Record<string, { agreed: number; of: number }>;
  disagreements: { case: string; mark: "pass" | "fail"; verdict: Verdict }[];
};

/** How far the judge agreed with Ana, as counts: on her passes and her fails apart, and by the failure name
 *  each of her fails carries. The judge agrees with a pass by `correct`, and with a fail by `incorrect`.
 *  An `unknown` agrees with neither, and is listed as a disagreement. */
export function agreement(marked: readonly MarkedAnswer[], verdicts: readonly Verdict[]): Agreement {
  const a: Agreement = { answers: marked.length, agreed: 0, passes: { agreed: 0, of: 0 }, fails: { agreed: 0, of: 0 }, byFailure: {}, disagreements: [] };
  marked.forEach((m, i) => {
    const v = verdicts[i];
    const agrees = m.mark === "pass" ? v.verdict === "correct" : v.verdict === "incorrect";
    const side = m.mark === "pass" ? a.passes : a.fails;
    side.of += 1;
    if (m.mark === "fail") { a.byFailure[m.failure] ??= { agreed: 0, of: 0 }; a.byFailure[m.failure].of += 1; }
    if (agrees) { side.agreed += 1; a.agreed += 1; if (m.mark === "fail") a.byFailure[m.failure].agreed += 1; }
    else a.disagreements.push({ case: m.case, mark: m.mark, verdict: v });
  });
  return a;
}

/** The agreement as the report's one line: counts, never a percentage alone. */
export function agreementLine(a: Pick<Agreement, "answers" | "agreed" | "passes" | "fails">): string {
  return `agreed with Ana on ${a.agreed} of her ${a.answers} held-out answers: ${a.passes.agreed} of ${a.passes.of} passes, ${a.fails.agreed} of ${a.fails.of} fails`;
}
