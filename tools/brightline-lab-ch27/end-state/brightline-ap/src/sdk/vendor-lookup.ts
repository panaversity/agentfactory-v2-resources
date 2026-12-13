// The vendor-lookup subagent (Lab 26, Task 5; 26.5). The lookups run in a window of its own, and one short
// line a vendor comes back to the parent.
//
// A subagent starts without the parent's conversation and without the parent's system prompt. This worker
// loads no settings files (settingSources: []), so no instruction file reaches it either. Every rule it
// needs is in its own prompt, below. Its only tool is find_vendor.
import { readFileSync } from "node:fs";
import type { AgentDefinition } from "@anthropic-ai/claude-agent-sdk";

export const VENDOR_LOOKUP = "vendor-lookup";

// The rules chosen for it, one at a time, from the worker's instructions. A subagent that only looks up
// vendors needs these four, and none of the others: it states no policy rule, writes no amount and decides nothing.
// Lab 27, Task 4: the prompt moved to a file, word for word, so the port on the OpenAI Agents SDK reads the
// same words. A subagent's prompt is an owned file, as the worker's instructions are.
export const VENDOR_LOOKUP_PROMPT = readFileSync(new URL("../../prompts/subagent-vendor-lookup.v1.md", import.meta.url), "utf8").trimEnd();

export function vendorLookupAgent(model: string): AgentDefinition {
  return {
    description: "Looks up a vendor's payment terms by vendor id. Give it one or more vendor ids. It answers one line for each: the id and the terms.",
    prompt: VENDOR_LOOKUP_PROMPT,
    tools: ["mcp__brightline__find_vendor"], // its only tool
    model,
    maxTurns: 6,
  };
}
