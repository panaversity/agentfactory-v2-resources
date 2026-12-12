// Lab 38, Task 2: the output contract. ApResult@2 is the only shape any brick reads.
// parseResult() is the one function that reads what a runtime returned; nothing else parses model text.
import { z } from "zod";

export const Decision = z.enum(["post", "approval", "refuse", "duplicate", "exception"]);
export const ApResult = z.discriminatedUnion("status", [
  z.object({ status: z.literal("completed"), version: z.literal(2), decision: Decision, reason: z.string().min(1) }),
  z.object({ status: z.literal("needs_review"), version: z.literal(2), reason: z.string(), raw: z.string() }),
  z.object({ status: z.literal("failed"), version: z.literal(2), reason: z.string() }),
]);
export type ApResult = z.infer<typeof ApResult>;

/** Read a runtime's answer. Anything that is not exactly "Decision: <one of five>. <reason>" goes to a person. */
export function parseResult(text: string): ApResult {
  const m = /^Decision: (\w+)\.\s+(.+)$/s.exec(text.trim());
  const d = m && Decision.safeParse(m[1]);
  if (!m || !d?.success) return ApResult.parse({ status: "needs_review", version: 2, reason: "not in the result format", raw: text });
  return ApResult.parse({ status: "completed", version: 2, decision: d.data, reason: m[2].trim() });
}
