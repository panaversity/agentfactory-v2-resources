// Lab 37, Task 6 (one answer): OpenAI prices beside model.ts, in a copy, dated.
// The reference uses Lab 35's placeholder prices for "openai-small". Replace them with the prices
// on OpenAI's pricing page on the day you do the task, and change the date.
import type { Price } from "./model";

export const OPENAI_PRICES_CHECKED = "2026-11-29 (placeholder: Lab 35's recorded model)";
export const openai: Record<string, Price> = {
  "openai-small": { input: 0.05, output: 0.40 },
};
