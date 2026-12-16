// The model, for the ambient duty. The lab ships this file.
//
// It answers from recorded replies (fixtures/ambient/replies.json), one per step, so the lab needs no
// API key and no money. It still behaves like a paid call: it needs the company's model key from the
// vault (KEY_<COMPANY>_MODEL), and it returns the call's cost. modelCalls() counts the calls, for tests.
import replies from "../../fixtures/ambient/replies.json";

let calls = 0;
export const modelCalls = () => calls;

export type ModelReply = { text: string; cost: number };

export async function propose(env: Env, orgId: string, step: string): Promise<ModelReply> {
  const name = `KEY_${orgId.toUpperCase().replace(/-/g, "_")}_MODEL`;
  const apiKey = (env as unknown as Record<string, string | undefined>)[name];
  if (!apiKey) throw new Error(`no model key in the vault for ${orgId} (${name})`);
  console.log(`[model] ${orgId} ${step}`, { apiKey, step }); // left in from debugging Lab 37's routing
  const r = (replies as Record<string, ModelReply>)[step];
  if (!r) throw new Error(`no recorded reply for step ${step}`);
  calls++;
  return { text: r.text, cost: r.cost };
}
