// Reading the hosted worker's files (Lab 23): an agent or a schedule is a Markdown file whose frontmatter
// is its settings and whose body is its text (F2), and an environment is a YAML file.
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";

export type MarkdownResource = { settings: Record<string, any>; body: string; head: string };

/** A Markdown file split at its two `---` lines. `head` is everything up to and including the second one. */
export function splitMarkdown(text: string): MarkdownResource {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) throw new Error("no frontmatter: the file must start with a block between two --- lines");
  return { settings: (parse(m[1]) ?? {}) as Record<string, any>, body: text.slice(m[0].length), head: m[0] };
}

export const readYaml = (path: string) => (parse(readFileSync(path, "utf8")) ?? {}) as Record<string, any>;

/** The files in a folder with one of these endings, sorted. README.md is never a resource. */
export function filesIn(dir: string, endings: string[]): string[] {
  let names: string[];
  try { names = readdirSync(dir); } catch { return []; }
  return names.filter((n) => n !== "README.md" && endings.some((e) => n.endsWith(e))).sort().map((n) => `${dir}/${n}`);
}

/** The newest versioned instructions file, prompts/ap-worker.v<N>.md. */
export function newestPrompt(root = "."): string {
  const versions = readdirSync(`${root}/prompts`).map((n) => n.match(/^ap-worker\.v(\d+)\.md$/)).filter((m) => m !== null)
    .map((m) => Number(m[1])).sort((a, b) => a - b);
  if (!versions.length) throw new Error("no prompts/ap-worker.v<N>.md");
  return `prompts/ap-worker.v${versions.at(-1)}.md`;
}

/** The hosted worker's instructions, built from the newest versioned prompt (decision E3):
 *  that file without its date sentence, because the portal puts the date at the start of every question
 *  (Task 10b), then the hosted worker's own lines from prompts/ap-worker.hosted.md. */
export function builtInstructions(root = "."): { text: string; from: string } {
  const from = newestPrompt(root);
  const rules = readFileSync(`${root}/${from}`, "utf8").replace(/ ?Today is [^.\n]*\.(?: "This week" means [^.\n]*\.)?/, "").trimEnd();
  const hosted = readFileSync(`${root}/prompts/ap-worker.hosted.md`, "utf8").trim();
  return { text: `${rules}\n${hosted}\n`, from };
}
