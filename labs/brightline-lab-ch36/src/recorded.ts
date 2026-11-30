// Recorded model answers. The lab ships this file: it lets every test run with no API key.
//
// A fixture is a list of rules. For each model call, the first rule that matches the
// conversation gives the answer. Rules read the conversation (the last tool and its result),
// never counters or IDs, so they keep working after a crash (33.6).
//
// Answers may use four placeholders:
//   {invoice}  the first invoice number in the user's message, such as INV-1001 or INV-A2001
//   {amount}   the amount from the last lookup_invoice result, such as 1250.00
//   {result}   the text of the last tool result
//   {user}     the latest user message (Lab 34: a Workflow's result arrives as a message)
import { fauxProvider, fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { FIXTURES } from "./fixtures";

export type Rule = {
  when: { afterTool?: string | null; resultStartsWith?: string; userIncludes?: string };
  reply: { tool?: { name: string; args: Record<string, string> }; text?: string };
  usage: { input: number; output: number };
};
export type Fixture = { model: string; rules: Rule[] };

function textOf(content: any): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((c) => c?.text ?? "").join("");
  return "";
}

export function read(messages: any[]) {
  const last = messages[messages.length - 1];
  const user = textOf([...messages].reverse().find((m) => m.role === "user")?.content); // the latest message
  const lookup = [...messages].reverse().find((m) => m.role === "toolResult" && m.toolName === "lookup_invoice");
  return {
    afterTool: last?.role === "toolResult" ? (last.toolName as string) : null,
    result: last?.role === "toolResult" ? textOf(last.content) : "",
    user,
    invoice: /INV-[A-Z]?\d+/.exec(user)?.[0] ?? "",
    amount: /\$([\d,]+\.\d\d)/.exec(lookup ? textOf(lookup.content) : "")?.[1]?.replace(/,/g, "") ?? "",
  };
}

/** Pick the recorded answer for this conversation. */
export function pick(fixture: Fixture, messages: any[]): Rule {
  const c = read(messages);
  for (const r of fixture.rules) {
    const w = r.when;
    if (w.afterTool !== undefined && w.afterTool !== c.afterTool) continue;
    if (w.resultStartsWith && !c.result.startsWith(w.resultStartsWith)) continue;
    if (w.userIncludes && !c.user.includes(w.userIncludes)) continue;
    return r;
  }
  throw new Error(`no recorded answer in ${fixture.model} after ${c.afterTool}: "${c.result.slice(0, 60)}"`);
}

function fill(s: string, c: ReturnType<typeof read>) {
  return s.replaceAll("{invoice}", c.invoice).replaceAll("{amount}", c.amount).replaceAll("{result}", c.result).replaceAll("{user}", c.user);
}

/** A pi-ai provider that answers from a fixture, and reports each call's recorded tokens. */
/** Lab 34: `before` runs before each model call. It returns null to go ahead, or a reply to give
 *  instead of calling the model, such as when the worker's budget is used up. */
export function recordedProvider(modelName: string, fixtureName: string, onUsage?: (u: Rule["usage"], model: string) => void,
                                 before?: (estimate: Rule["usage"], model: string) => Promise<string | null>) {
  const fixture = FIXTURES[modelName]?.[fixtureName];
  if (!fixture) throw new Error(`no fixture ${modelName}/${fixtureName}`);
  const faux = fauxProvider({ provider: "recorded", models: [{ id: fixture.model }] });
  const step = async (context: any) => {
    const messages = context.messages ?? [];
    const rule = pick(fixture, messages);
    const c = read(messages);
    const stop = before ? await before(rule.usage, fixture.model) : null;
    if (stop) return fauxAssistantMessage(fauxText(stop));
    onUsage?.(rule.usage, fixture.model);
    if (rule.reply.tool) {
      const args = Object.fromEntries(Object.entries(rule.reply.tool.args).map(([k, v]) => [k, fill(v, c)]));
      return fauxAssistantMessage(fauxToolCall(rule.reply.tool.name, args), { stopReason: "toolUse" });
    }
    return fauxAssistantMessage(fauxText(fill(rule.reply.text ?? "", c)));
  };
  faux.setResponses(Array.from({ length: 5000 }, () => step));
  return faux;
}
