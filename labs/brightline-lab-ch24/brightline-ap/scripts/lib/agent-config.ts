// The configuration check's rules (Lab 23, Tasks 2 and 6): npm run check:agent-config.
// It reads agents/, environments/, deployments/ and the code, and returns every failure in plain words.
// Test agents in tests/agents/ are applied by hand for one task and archived at its end, so it skips them.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { builtInstructions, filesIn, readYaml, splitMarkdown } from "./agent-files.ts";

export const FILE_TOOLS = ["read", "glob", "grep"];
export const CONNECTOR_TOOLS = ["find_vendor", "list_open_invoices", "get_purchase_order", "search_policy"];
const SESSION_FILE = "src/hosted/start-session.ts";
const CODE_DIRS = ["src", "scripts", "apps", "servers", "ports", "py"];

type Config = { name?: string; enabled?: boolean; permission_policy?: { type?: string } };
type Toolset = { type?: string; default_config?: Config; configs?: Config[] };

function csv(path: string): Record<string, string>[] {
  const [head, ...lines] = readFileSync(path, "utf8").trim().split("\n");
  const names = head.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [names[i], v])));
}

/** The words no agent's instructions may hold: every company and every test person (23.2, matrix row S4). */
export function forbiddenNames(root: string): string[] {
  const companies = csv(`${root}/data/companies.csv`).flatMap((c) => [c.company_id, c.name, c.short_name]);
  const people = csv(`${root}/data/test-people.csv`).flatMap((p) => [p.name, p.email]);
  return [...new Set([...companies, ...people].filter(Boolean))];
}

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rule 1: every environment names its network, and never `unrestricted`. */
export function environmentFailures(file: string, env: Record<string, any>): string[] {
  const type = env?.config?.networking?.type;
  if (type === undefined) return [`${file}: no networking. A sandbox with none gets unrestricted, so write it down (23.7).`];
  if (type === "unrestricted") return [`${file}: networking is unrestricted. Use limited, with allowed_hosts.`];
  return [];
}

/** Rules 2, 3 and 6: one agent's built-in tools, its instructions, and its connector's tools. */
export function agentFailures(file: string, settings: Record<string, any>, body: string, names: string[]): string[] {
  const out: string[] = [];
  const toolsets = (settings.tools ?? []) as Toolset[];
  for (const t of toolsets.filter((t) => t.type?.startsWith("agent_toolset"))) {
    if (t.default_config?.enabled !== false) out.push(`${file}: the built-in toolset is not off by default.`);
    for (const c of t.configs ?? [])
      if (c.enabled !== false && !FILE_TOOLS.includes(c.name ?? "")) out.push(`${file}: the built-in tool ${c.name} is on. Only read, glob and grep may be.`);
  }
  for (const t of toolsets.filter((t) => !t.type?.startsWith("agent_toolset") && t.type !== "mcp_toolset"))
    out.push(`${file}: a tool of type ${t.type} is declared. Only the built-in file tools and the connector's tools may be.`);
  for (const name of names)
    if (new RegExp(`(^|[^A-Za-z0-9_])${escaped(name)}($|[^A-Za-z0-9_])`, "i").test(body))
      out.push(`${file}: the instructions name "${name}". One definition serves every company (23.2).`);
  for (const t of toolsets.filter((t) => t.type === "mcp_toolset")) {
    if (t.default_config?.enabled !== false || t.default_config?.permission_policy?.type !== "always_ask")
      out.push(`${file}: the connector's default is not off with always_ask.`);
    for (const c of t.configs ?? [])
      if (c.enabled !== false && !CONNECTOR_TOOLS.includes(c.name ?? "")) out.push(`${file}: the connector tool ${c.name} is on. Only the four in the worker contract may be.`);
  }
  return out;
}

/** Rule 5: every schedule has a budget. */
export function deploymentFailures(file: string, settings: Record<string, any>): string[] {
  const amount = settings?.budget?.max_list_cost?.amount;
  return settings?.budget?.type === "limit" && Number(amount) > 0 ? [] : [`${file}: no budget. Every schedule needs one (23.5).`];
}

function codeFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) codeFiles(path, out);
    else if (/\.(ts|mts|js|mjs|py)$/.test(name)) out.push(path);
  }
  return out;
}

/** Rule 4: only src/hosted/start-session.ts creates a session, and the portal never imports startTestSession. */
export function codeFailures(root: string): string[] {
  const out: string[] = [];
  for (const dir of CODE_DIRS)
    for (const path of codeFiles(`${root}/${dir}`)) {
      const file = path.slice(root.length + 1);
      const text = readFileSync(path, "utf8");
      if (file !== SESSION_FILE && /\bsessions\s*\.\s*create\s*\(/.test(text))
        out.push(`${file}: calls the platform's session-create method. Only ${SESSION_FILE} may.`);
      if (file.startsWith("apps/portal/") && /\bstartTestSession\b/.test(text))
        out.push(`${file}: the portal uses startTestSession. It may use only startPersonSession.`);
    }
  return out;
}

/** Every failure in the repository at `root`. An empty list means the check passes. */
export function checkAgentConfig(root = "."): string[] {
  const out: string[] = [];
  const names = forbiddenNames(root);
  const environments = filesIn(`${root}/environments`, [".yaml", ".yml"]);
  if (!environments.length) out.push("environments/: no environment file.");
  for (const path of environments) out.push(...environmentFailures(path.slice(root.length + 1), readYaml(path)));
  for (const path of filesIn(`${root}/agents`, [".md"])) {
    const { settings, body } = splitMarkdown(readFileSync(path, "utf8"));
    out.push(...agentFailures(path.slice(root.length + 1), settings, body, names));
  }
  for (const path of filesIn(`${root}/deployments`, [".md"]))
    out.push(...deploymentFailures(path.slice(root.length + 1), splitMarkdown(readFileSync(path, "utf8")).settings));
  out.push(...codeFailures(root));
  // Decision E3: the worker's instructions are built from the newest versioned prompt, never edited in place.
  if (existsSync(`${root}/agents/ap-worker.md`) && existsSync(`${root}/prompts/ap-worker.hosted.md`)) {
    const built = builtInstructions(root);
    if (splitMarkdown(readFileSync(`${root}/agents/ap-worker.md`, "utf8")).body.trim() !== built.text.trim())
      out.push(`agents/ap-worker.md: the instructions differ from ${built.from} with prompts/ap-worker.hosted.md. Run npm run agent:build.`);
  }
  return out;
}
