// A summary on demand, and the swap in your own copy (Lab 26, Task 4; 26.4).
//
// By threshold, the API summarizes inside one of the session's requests. On demand, your code asks for the
// summary in a request of its own, which carries no context editing: one request cannot ask for both.
// The response holds only the summary block. Your own copy then starts with that block, exactly as it came,
// in place of the messages it summarizes.
import type { BetaMessagesClient, BetaRequest } from "./session.js";
import type { Block, TraceMessage, Usage } from "./session-trace.js";

export const ON_DEMAND_BETA = "compact-2026-09-04";

export type SummaryOutcome =
  | { arrived: true; block: Block; usage: Usage }
  | { arrived: false; why: string; usage: Usage | null };

/** The request for one summary on demand: the conversation, the summary's instructions, and no clearing. */
export function summaryRequest(base: Pick<BetaRequest, "model" | "system" | "tools" | "messages">, instructions: string): BetaRequest {
  return { ...base, max_tokens: 4096, betas: [ON_DEMAND_BETA], compaction: { type: "summarize", instructions } };
}

/** Ask for one summary on demand. The stop reason is read before anything looks for the block. */
export async function summarizeNow(client: BetaMessagesClient, base: Pick<BetaRequest, "model" | "system" | "tools" | "messages">, instructions: string): Promise<SummaryOutcome> {
  const request = summaryRequest(base, instructions);
  if ("context_management" in request) throw new Error("A summary on demand goes in a request of its own, with no context editing.");
  const response = await client.beta.messages.create(request);
  const usage = response.usage as Usage;
  if (response.stop_reason !== "compaction") return { arrived: false, why: `The stop reason was ${response.stop_reason}, not compaction.`, usage };
  const block = (response.content as unknown as Block[]).find((b) => b.type === "compaction");
  if (!block || typeof block.content !== "string" || !block.content) return { arrived: false, why: "The summary block has no content.", usage };
  return { arrived: true, block, usage };
}

/** Your own copy after a summary on demand: the block, exactly as it came, then anything added after the
 *  request that was summarized. `summarized` is how many messages that request held. Nothing else changes. */
export function swapSummary(copy: readonly TraceMessage[], summarized: number, block: Block): TraceMessage[] {
  if (summarized < 1 || summarized > copy.length) throw new Error("The swap needs the number of messages the summary request held.");
  return [{ role: "assistant", content: [block] }, ...copy.slice(summarized)];
}

/** Fails a request's messages that a summary on demand has been swapped into wrongly: the block must be
 *  first, unchanged, and no summarized message may come after it. */
export function assertSwapped(messages: readonly TraceMessage[], block: Block, summarizedMessages: readonly TraceMessage[]): void {
  const first = messages[0];
  const head = first && Array.isArray(first.content) ? first.content[0] : undefined;
  if (!head || JSON.stringify(head) !== JSON.stringify(block)) throw new Error("The request leaves the summary block out, or changed it. Send it back first, exactly as it came.");
  const old = new Set(summarizedMessages.map((m) => JSON.stringify(m)));
  if (messages.slice(1).some((m) => old.has(JSON.stringify(m)))) throw new Error("The request keeps summarized messages after the summary block.");
}
