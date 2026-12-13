// Builds the hosted worker's instructions (decision E3 of the Labs 24 to 27 plan).
//
//   npm run agent:build             writes the body of agents/ap-worker.md
//   npm run agent:build -- --check  fails if the body differs from what this would write
//
// One file holds the worker's rules: the newest prompts/ap-worker.v<N>.md. The body of agents/ap-worker.md
// is that file without its date sentence, then the lines in prompts/ap-worker.hosted.md. The frontmatter,
// which is the agent's settings, is never touched. To change a rule, write the next version of the prompt
// file and run this again: npm run check:agent-config fails until you do.
import { readFileSync, writeFileSync } from "node:fs";
import { builtInstructions, splitMarkdown } from "./lib/agent-files.ts";

const FILE = "agents/ap-worker.md";
const current = readFileSync(FILE, "utf8");
const { head, body } = splitMarkdown(current);
const built = builtInstructions();
if (process.argv.includes("--check")) {
  if (body.trim() !== built.text.trim()) {
    console.error(`${FILE}: the instructions differ from ${built.from} with prompts/ap-worker.hosted.md. Run npm run agent:build.`);
    process.exit(1);
  }
  console.log(`${FILE}: built from ${built.from}`);
} else {
  writeFileSync(FILE, `${head}\n${built.text}`);
  console.log(`${FILE}: instructions written from ${built.from}`);
}
