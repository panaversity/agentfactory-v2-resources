// The month-end review as an orchestrator with subagents (Lab 27, Task 1; 27.3, 27.4), on the Claude Agent SDK.
//
// The orchestrator gets Dave's request and a short list of subagent definitions. Nothing here tells it when
// to use a subagent, or how many: the model decides the split, and what it tells each helper. It keeps the
// four read tools, so handing a lookup to a subagent is its choice and never the only way.
// What your code holds is below, each as one line: the list of subagents, how deep they may go, how many may
// run at once, the turn limit, the budget, the built-in subagent turned off, and forks denied.
import { readFileSync } from "node:fs";
import type { AgentDefinition, Options } from "@anthropic-ai/claude-agent-sdk";
import type { MemoryOwner } from "../loop/memory.ts";
import { sessionInstructions } from "../loop/session-instructions.ts";
import { claudeOptions, type WorkerSettings } from "../sdk/claude-agent.ts";
import { memoryServer } from "../sdk/month-end.ts";
import { READ_TOOLS } from "../sdk/policy.ts";
import { VENDOR_LOOKUP, vendorLookupAgent } from "../sdk/vendor-lookup.ts";

export type OrchestratorRun = {
  memory: MemoryOwner; // whose notes this run may read: one person at one company
  memoryRoot?: string; // tests point the memory handler at a folder of their own
};

/** The limits your code holds on the run. The model cannot change one of them. */
export const ORCHESTRATOR_LIMITS = {
  maxTurns: 60, // the turn limit. With none set, the SDK has no limit
  maxBudgetUsd: 1.0, // a review's budget. Subagents spend from the same dollar
  subagentDepth: 1, // a subagent may not start a subagent of its own
  subagentsAtOnce: 2, // at most two run at the same time
} as const;

export const PO_LOOKUP = "po-lookup";
export const POLICY_SEARCH = "policy-search";

const prompt = (name: string) => readFileSync(new URL(`../../prompts/subagent-${name}.v1.md`, import.meta.url), "utf8").trimEnd();
// Each subagent's own prompt is a file, so the port on the OpenAI Agents SDK reads the same words (Task 4).
export const PO_LOOKUP_PROMPT = prompt(PO_LOOKUP);
export const POLICY_SEARCH_PROMPT = prompt(POLICY_SEARCH);

/** The list of subagents: yours, and only yours. Each has its own prompt, the one tool its step needs, a turn
 *  limit of its own, and runs in the foreground, so its report comes back before the parent goes on. */
export function subagents(model: string): Record<string, AgentDefinition> {
  return {
    [VENDOR_LOOKUP]: { ...vendorLookupAgent(model), background: false },
    [PO_LOOKUP]: {
      description: "Looks up the purchase order of an invoice by invoice number. Give it one or more invoice numbers. It answers one line for each: the purchase order, both amounts and whether they match.",
      prompt: PO_LOOKUP_PROMPT, tools: ["mcp__brightline__get_purchase_order"], model, maxTurns: 6, background: false,
    },
    [POLICY_SEARCH]: {
      description: "Finds the policy line for a question about accounts payable policy. Give it one or more questions. It answers one line for each: the rule's words, then its file and line.",
      prompt: POLICY_SEARCH_PROMPT, tools: ["mcp__brightline__search_policy"], model, maxTurns: 6, background: false,
    },
  };
}

/** The orchestrator's instructions: the newest version of the worker's rules, then the two lines of
 *  prompts/month-end-orchestrator.v1.md. They say to wait for a report. They do not say when to use a subagent. */
export function orchestratorInstructions(root = "."): string {
  return `${sessionInstructions("newest", root)}${readFileSync(`${root}/prompts/month-end-orchestrator.v1.md`, "utf8").trim()}\n`;
}

export function orchestratorOptions(s: WorkerSettings, run: OrchestratorRun, log: (line: string) => void, abort: AbortController): Options {
  const base = claudeOptions(s, log, abort);
  return {
    ...base,
    systemPrompt: orchestratorInstructions(),
    // [] keeps every settings file out, so no instruction file reaches the orchestrator or a subagent (26.5).
    settingSources: [],
    maxTurns: ORCHESTRATOR_LIMITS.maxTurns, // the turn limit
    maxBudgetUsd: ORCHESTRATOR_LIMITS.maxBudgetUsd, // the $1.00 budget
    env: {
      ...base.env,
      CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: String(ORCHESTRATOR_LIMITS.subagentDepth), // how deep subagents may go
      CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: String(ORCHESTRATOR_LIMITS.subagentsAtOnce), // how many may run at once
      CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS: "1", // the built-in general-purpose subagent, turned off
    },
    disallowedTools: ["Agent(fork)"], // forks denied: a fork copies the conversation so far (27.6)
    tools: ["Agent"], // the one built-in tool left on: it starts a subagent
    agents: subagents(s.model), // the list of subagents
    // The memory handler serves run.memory's folder and no other: one person at one company (26.6).
    mcpServers: { ...base.mcpServers, memory: memoryServer(run.memory, run.memoryRoot) },
    allowedTools: [...READ_TOOLS.map((t) => `mcp__brightline__${t}`), "mcp__memory__memory", "Agent"],
  };
}
