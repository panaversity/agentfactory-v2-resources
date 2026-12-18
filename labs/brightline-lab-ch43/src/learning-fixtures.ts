// Lab 36's recorded answers. The lab ships this file: tests and dev runs need no API key.
import month from "../fixtures/learning/month.json";
import texts from "../fixtures/learning/invoice-texts.json";
import heldoutAnswers from "../fixtures/learning/heldout-answers.json";
import judge from "../fixtures/learning/judge.json";
import haikuDream from "../fixtures/learning/reflect/claude-haiku-5-5.json";
import openaiDream from "../fixtures/learning/reflect/openai-small.json";
import switchRuns from "../fixtures/learning/switch.json";

export const MONTH = month as { tenant: string; worker: string; month: string; records: any[] };
export const INVOICE_TEXTS = texts as Record<string, string>;
export const SWITCH = (switchRuns as any).runs as Record<string, Record<string, { answer: string; usedMemories: string[] }>>;

const DREAMS: Record<string, any> = { "claude-haiku-5-5": haikuDream, "openai-small": openaiDream };
/** Dreaming's recorded answer for a reflect model: the token use of each question, and the candidates it proposed. */
export function recordedDream(model: string) {
  const d = DREAMS[model];
  if (!d) throw new Error(`no recorded dreaming answers for ${model}`);
  return d as { model: string; calls: Record<"why" | "merge" | "procedures", { input: number; output: number }>; candidates: any[] };
}

/** The worker's recorded answer to a held-out case, on the baseline or with one candidate applied (by its ref). */
export function recordedAnswer(caseId: string, candidateRef?: string): string {
  const a = heldoutAnswers as any;
  return (candidateRef && a.withCandidate[candidateRef]?.[caseId]) ?? a.baseline[caseId];
}

/** A judge model's recorded verdict on one answer to one case, and the tokens one verdict uses. */
export function recordedVerdict(caseId: string, answer: string): "right" | "wrong" {
  return ((judge as any).verdicts[`${caseId}::${answer}`] ?? "wrong") as "right" | "wrong";
}
export const JUDGE_USAGE = (judge as any).usage as { input: number; output: number };
