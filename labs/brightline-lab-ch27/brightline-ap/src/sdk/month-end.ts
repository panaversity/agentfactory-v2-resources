// The month-end review on the Claude Agent SDK (Lab 26, Task 5). Tasks 2 to 4 ran on your own loop. A
// subagent needs a harness, so this task changes runtime, and starts with a baseline run of its own.
//
// The worker gets the newest version of the worker's instructions and the memory handler from
// src/loop/memory.ts, served to the harness as one in-process tool. With `subagent` on, the parent asks
// vendor-lookup for a vendor's terms and may not call find_vendor itself.
import { readFileSync } from "node:fs";
import { createSdkMcpServer, tool, type Options } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { memoryHandler, type MemoryOwner } from "../loop/memory.js";
import { sessionInstructions } from "../loop/session-instructions.js";
import { claudeOptions, type WorkerSettings } from "./claude-agent.js";
import { READ_TOOLS } from "./policy.js";
import { VENDOR_LOOKUP, vendorLookupAgent } from "./vendor-lookup.js";

export type MonthEndRun = {
  subagent: boolean; // false: this task's baseline. true: the lookups in vendor-lookup
  projectSettings?: boolean; // Task 5, step 7 only: load the project's settings files for one run
  memory: MemoryOwner;
  memoryRoot?: string;
};

/** The memory handler as a tool the harness can call: the same folder, the same refusals (26.6). */
export function memoryServer(owner: MemoryOwner, root?: string) {
  const handle = memoryHandler(owner, root);
  const memory = tool("memory", "Read and write your notes under /memories. Commands: view, create, str_replace, insert, delete, rename. Every path starts with /memories/.",
    { command: z.string(), path: z.string().optional(), file_text: z.string().optional(), old_str: z.string().optional(), new_str: z.string().optional(),
      insert_line: z.number().optional(), insert_text: z.string().optional(), old_path: z.string().optional(), new_path: z.string().optional() },
    async (args) => { const r = handle(args); return { content: [{ type: "text", text: r.text }], isError: !r.ok }; });
  return createSdkMcpServer({ name: "memory", version: "1.0.0", tools: [memory] });
}

/** The parent's instructions: the newest version of the worker's rules, and, with the subagent on, the
 *  lines in prompts/ap-worker.subagent.md, as prompts/ap-worker.hosted.md adds the hosted worker's. */
export function monthEndInstructions(subagent: boolean, root = "."): string {
  const rules = sessionInstructions("newest", root);
  return subagent ? `${rules}${readFileSync(`${root}/prompts/ap-worker.subagent.md`, "utf8").trim()}\n` : rules;
}

export function monthEndOptions(s: WorkerSettings, run: MonthEndRun, log: (line: string) => void, abort: AbortController): Options {
  const base = claudeOptions(s, log, abort);
  // With the subagent on, find_vendor is the subagent's tool and not the parent's.
  const parentTools = READ_TOOLS.filter((t) => !(run.subagent && t === "find_vendor")).map((t) => `mcp__brightline__${t}`);
  return {
    ...base,
    systemPrompt: monthEndInstructions(run.subagent),
    // [] keeps every settings file out, so no instruction file reaches the worker or a subagent (22.9).
    // Step 7 turns "project" on for one run, to see the project's CLAUDE.md reach the subagent, and off again.
    settingSources: run.projectSettings ? ["project"] : [],
    mcpServers: { ...base.mcpServers, memory: memoryServer(run.memory, run.memoryRoot) },
    allowedTools: [...parentTools, "mcp__memory__memory", ...(run.subagent ? ["Agent"] : [])],
    ...(run.subagent ? { tools: ["Agent"], agents: { [VENDOR_LOOKUP]: vendorLookupAgent(s.model) } } : {}),
  };
}
