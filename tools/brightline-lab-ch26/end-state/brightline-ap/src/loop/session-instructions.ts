// Which instructions a long session runs on (Lab 26). One file holds the worker's rules: the newest
// prompts/ap-worker.v<N>.md, the file agents/ap-worker.md is built from. A session takes it without its
// date sentence, because the session's first message gives the day.
import { readdirSync, readFileSync } from "node:fs";

/** "newest", or a version's name such as "ap-worker.v2". */
export function sessionInstructionsFile(which: string, root = "."): string {
  if (which !== "newest") return `${root}/prompts/${which}.md`;
  const versions = readdirSync(`${root}/prompts`).flatMap((n) => { const m = n.match(/^ap-worker\.v(\d+)\.md$/); return m ? [Number(m[1])] : []; }).sort((a, b) => a - b);
  if (!versions.length) throw new Error("no prompts/ap-worker.v<N>.md");
  return `${root}/prompts/ap-worker.v${versions.at(-1)}.md`;
}

export function sessionInstructions(which: string, root = "."): string {
  return readFileSync(sessionInstructionsFile(which, root), "utf8").replace(/ ?Today is [^.\n]*\.(?: "This week" means [^.\n]*\.)?/, "").trimEnd() + "\n";
}
