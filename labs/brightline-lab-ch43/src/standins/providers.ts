// A stand-in for three model providers behind Brightline's gateway. The lab ships this file.
// Lab 39 uses it instead of real providers, so the lab needs no API key and no money.
//
// What it copies from the real thing (39.2 to 39.4):
// - send() is the wire: every request that reaches it has left your worker. wire() lists them, with their size in bytes.
// - Each provider answers from recorded replies (fixtures/models/replies.json), one per step.
// - A provider can keep a conversation on its side: pass previousResponseId and it reads its own earlier turns.
//   Another provider has never seen those turns, and refuses the id.
// - A proposal step is answered only when the request (with that provider's own earlier turns) holds the facts the step needs.
import replies from "../../fixtures/models/replies.json";

export const PROVIDERS = { anthropic: "claude-haiku-5-5", deepseek: "deepseek-flash", alibaba: "qwen3.7-flash" } as const;
export type Provider = keyof typeof PROVIDERS;

export type Message = { role: "system" | "user" | "assistant"; content: string };
export type WireRequest = {
  provider: Provider; model: string; key: string;
  orgId?: string; taskId?: string; step: string;
  messages: Message[]; previousResponseId?: string;
};
export type WireReply = { id: string; text: string; inputTokens: number; outputTokens: number };
type Recorded = { text: string; needs: string[]; inputTokens: number; outputTokens: number };

const sentLog: { provider: Provider; model: string; orgId?: string; taskId?: string; step: string; bytes: number }[] = [];
/** For tests: every request that reached a provider, in order. The key is never kept. */
export const wire = () => sentLog.map((s) => ({ ...s }));

const conversations = new Map<string, string>(); // response id -> everything that provider has seen in that conversation
let n = 0;

export async function send(req: WireRequest): Promise<WireReply> {
  const { key, ...rest } = req;
  sentLog.push({ provider: req.provider, model: req.model, orgId: req.orgId, taskId: req.taskId, step: req.step, bytes: JSON.stringify(rest).length });
  if (!PROVIDERS[req.provider]) throw new Error(`no such provider: ${req.provider}`);
  if (PROVIDERS[req.provider] !== req.model) throw new Error(`${req.provider} does not serve ${req.model}`);
  if (!key) throw new Error(`${req.provider}: no credential`);
  let seen = "";
  if (req.previousResponseId) {
    const earlier = conversations.get(req.previousResponseId);
    if (!earlier || !req.previousResponseId.startsWith(`${req.provider}-`))
      throw new Error(`${req.provider}: unknown previous_response_id ${req.previousResponseId}; this provider never saw that conversation`);
    seen = earlier;
  }
  const r = (replies as unknown as Record<string, Record<string, Recorded>>)[req.provider][req.step];
  if (!r) throw new Error(`${req.provider}: no recorded reply for step ${req.step}`);
  seen += "\n" + req.messages.map((m) => m.content).join("\n");
  const missing = r.needs.filter((x) => !seen.includes(x));
  const text = missing.length ? `I need more details to answer: I can't see ${missing.join(", ")} in this conversation.` : r.text;
  const id = `${req.provider}-resp-${++n}`;
  conversations.set(id, seen + "\n" + text);
  return { id, text, inputTokens: r.inputTokens, outputTokens: r.outputTokens };
}
