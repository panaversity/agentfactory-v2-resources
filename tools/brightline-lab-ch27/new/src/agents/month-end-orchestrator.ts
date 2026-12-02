// The month-end review as an orchestrator with subagents (Lab 27, Task 1; 27.3, 27.4), on the Claude Agent SDK.
//
// THIS IS A STUB: the SDK's options with settingSources empty, and nothing else. You build it in Task 1.
// The orchestrator gets Dave's request and a short list of subagent definitions. vendor-lookup, from
// Lab 26, is one (src/sdk/vendor-lookup.ts). You do not tell it when to use a subagent, or how many.
// Your code holds its limits, each as a line you can point to.
import type { Options } from "@anthropic-ai/claude-agent-sdk";
import type { MemoryOwner } from "../loop/memory.ts";
import type { WorkerSettings } from "../sdk/claude-agent.ts";

export type OrchestratorRun = {
  memory: MemoryOwner; // whose notes this run may read: one person at one company
  memoryRoot?: string; // tests point the memory handler at a folder of their own
};

export function orchestratorOptions(s: WorkerSettings, run: OrchestratorRun, log: (line: string) => void, abort: AbortController): Options {
  void s; void run; void log; void abort;
  return {
    // [] keeps every settings file out, so no instruction file reaches the orchestrator or a subagent (26.5).
    settingSources: [],
  };
}
