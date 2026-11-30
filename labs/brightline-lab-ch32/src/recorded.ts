// Recorded model answers. The lab ships this file: it lets every test run with no API key.
// A fixture is a list of rules. For each model call, the first rule that matches the
// transcript gives the answer, and its recorded token counts go into the usage log.
import { fauxProvider, fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import haikuAp from "../fixtures/haiku/ap.json";
import economyAp from "../fixtures/economy/ap.json";
import haikuGolden from "../fixtures/haiku/golden.json";
import economyGolden from "../fixtures/economy/golden.json";

export type Rule = {
  when: { afterTool?: string | null; resultStartsWith?: string; userIncludes?: string };
  reply: { tool?: { name: string; args: Record<string, unknown> }; text?: string };
  usage: { input: number; output: number };
};
export type Fixture = { model: string; rules: Rule[] };

export const FIXTURES: Record<string, Record<string, Fixture>> = {
  haiku: { ap: haikuAp as Fixture, golden: haikuGolden as Fixture },
  economy: { ap: economyAp as Fixture, golden: economyGolden as Fixture },
};

function textOf(content: any): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((c) => c?.text ?? "").join("");
  return "";
}

/** Pick the recorded answer for this transcript. */
export function pick(fixture: Fixture, messages: any[]): Rule {
  const last = messages[messages.length - 1];
  const afterTool = last?.role === "toolResult" ? last.toolName : null;
  const result = last?.role === "toolResult" ? textOf(last.content) : "";
  const firstUser = textOf(messages.find((m) => m.role === "user")?.content);
  for (const r of fixture.rules) {
    const w = r.when;
    if (w.afterTool !== undefined && w.afterTool !== afterTool) continue;
    if (w.resultStartsWith && !result.startsWith(w.resultStartsWith)) continue;
    if (w.userIncludes && !firstUser.includes(w.userIncludes)) continue;
    return r;
  }
  throw new Error(`no recorded answer in ${fixture.model} for this transcript (after ${afterTool})`);
}

/** A pi-ai provider that answers from a fixture, and reports each call's recorded usage. */
export function recordedProvider(modelName: string, fixtureName: string, onUsage?: (u: Rule["usage"]) => void) {
  const fixture = FIXTURES[modelName]?.[fixtureName];
  if (!fixture) throw new Error(`no fixture ${modelName}/${fixtureName}`);
  const faux = fauxProvider({ provider: "recorded", models: [{ id: fixture.model }] });
  const step = (context: any) => {
    const rule = pick(fixture, context.messages ?? []);
    onUsage?.(rule.usage);
    if (rule.reply.tool) return fauxAssistantMessage(fauxToolCall(rule.reply.tool.name, rule.reply.tool.args), { stopReason: "toolUse" });
    return fauxAssistantMessage(fauxText(rule.reply.text ?? ""));
  };
  faux.setResponses(Array.from({ length: 1000 }, () => step));
  return faux;
}
