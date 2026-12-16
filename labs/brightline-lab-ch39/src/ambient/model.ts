// The model, for the ambient duty. Lab 39 ships this version.
//
// Since Lab 38 it calls a provider over the wire (src/standins/providers.ts), so you can see what leaves
// the worker. It always calls Anthropic: there is no catalog, no route and no log yet. Task 1 changes that.
import { send, type Message } from "../standins/providers";
export type { Message };

let calls = 0;
export const modelCalls = () => calls;

export type ModelReply = { text: string; cost: number; responseId: string };
export type ModelRequest = { dutyId?: string; taskId?: string; messages?: Message[]; previousResponseId?: string };

export async function propose(env: Env, orgId: string, step: string, req: ModelRequest = {}): Promise<ModelReply> {
  const name = `KEY_${orgId.toUpperCase().replace(/-/g, "_")}_MODEL`;
  const key = (env as unknown as Record<string, string | undefined>)[name];
  if (!key) throw new Error(`no model key in the vault for ${orgId} (${name})`);
  console.log(`[model] ${orgId} ${step}`);
  const r = await send({ provider: "anthropic", model: "claude-haiku-5-5", key, orgId, taskId: req.taskId, step,
    messages: req.messages ?? [], previousResponseId: req.previousResponseId });
  calls++;
  return { text: r.text, cost: (r.inputTokens * 0.10 + r.outputTokens * 0.50) / 1e6, responseId: r.id };
}
