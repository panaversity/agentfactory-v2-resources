// Lab 38: the adapters this worker can run on. The rest of the worker picks one by name, from the manifest.
import type { RuntimeAdapter } from "./port";
import { piAdapter } from "./pi";
import { openaiAdapter } from "./openai";

export type { RuntimeAdapter } from "./port";
export function adapters(env: Env): Record<"pi" | "openai", RuntimeAdapter> {
  return { pi: piAdapter(env), openai: openaiAdapter(env) };
}
