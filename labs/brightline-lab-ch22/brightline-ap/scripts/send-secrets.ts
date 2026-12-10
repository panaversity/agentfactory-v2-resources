// Sends a Worker's secrets from an env file to Cloudflare, one by one, without printing them.
//   node ../../scripts/send-secrets.ts <env file> [--mode staging|production]
// Run it from the Worker's folder (npm run secrets:staging does). Each KEY=value line becomes a Worker
// secret through `cf workers secrets update KEY`, with the value on standard input, never on the command
// line, where it would show in the process list and the shell history. Each secret makes a new version of
// the Worker that is deployed at once, so send them before you test the deployed Worker.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const [file, ...rest] = process.argv.slice(2);
if (!file) throw new Error("usage: send-secrets.ts <env file> [--mode <mode>]");
const modeAt = rest.indexOf("--mode");
const mode = modeAt >= 0 ? rest[modeAt + 1] : undefined;

const secrets: [string, string][] = [];
for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z][A-Z0-9_]*)\s*=(.*)$/.exec(line);
  if (m) secrets.push([m[1], m[2].trim().replace(/^"(.*)"$/, "$1")]);
}
if (secrets.length === 0) throw new Error(`no KEY=value lines in ${file}`);

for (const [name, value] of secrets) {
  if (!value) throw new Error(`${name} has no value in ${file}: run npm run keys first`);
  const args = ["cf", "workers", "secrets", "update", name, "--type", "secret_text", ...(mode ? ["--mode", mode] : [])];
  // stdout is dropped, because it repeats the Worker's settings; errors still show.
  const r = spawnSync("npx", args, { input: value, stdio: ["pipe", "ignore", "inherit"] });
  if (r.status !== 0) throw new Error(`cf could not set ${name} (exit ${r.status}); nothing after it was sent`);
  console.log(`set ${name}${mode ? ` (${mode})` : ""}`);
}
console.log(`${secrets.length} secrets sent. Values are never printed.`);
