// Apply the worker's files to the hosted platform, plan first (Lab 23, Tasks 2, 5, 12 and 13; F2).
//
//   npm run agent:apply -- --env staging              the plan only: `ant apply --dry-run`, which changes nothing
//   npm run agent:apply -- --env staging --apply      the plan, then your "yes", then `ant apply --yes .`
//   npm run agent:apply -- --env staging --ci --apply GitHub Actions: workload identity, no key file, no question
//   ... --folder tests                                another folder of files, such as Task 8's test agent
//
// What `ant` reads from the folder: agents/, environments/, skills/ and deployments/ (F2).
// Before anything, it rebuilds nothing and checks everything: `agents/ap-worker.md` must match its
// prompt (agent:build --check) and the configuration check must pass, or no plan is even asked for.
//
// One lock file per workspace: claude-lock.<env>.json. It is passed with --lock-file if the installed
// `ant` has that option, or else copied to claude-lock.json before the run and back after it (F2).
//
// The key: with no --ci, this script starts itself again with .secrets/anthropic.env as an input, and
// `ant` reads ANTHROPIC_API_KEY from its environment. With --ci it uses no key file and refuses to run
// if a key is set: `ant` gets its short-lived platform token from the job's workload identity (F6).
// Nothing here prints the environment.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "./lib/admin.ts";
import { stagingOnly, withPlatformKey } from "./lib/platform.ts";

const argv = process.argv.slice(2);
const args = parseArgs(argv);
const env = args.one("env") === "production" && args.flag("yes-production") ? "production" : stagingOnly(args.one("env"));
const ci = args.flag("ci");
const folder = args.one("folder") ?? ".";
if (ci) {
  if (process.env.ANTHROPIC_API_KEY) { console.error("stopped: --ci uses workload identity. Remove ANTHROPIC_API_KEY from this job (Task 13)."); process.exit(1); }
  for (const name of ["ANTHROPIC_FEDERATION_RULE_ID", "ANTHROPIC_ORGANIZATION_ID", "ANTHROPIC_SERVICE_ACCOUNT_ID", "ANTHROPIC_IDENTITY_TOKEN_FILE"]) {
    if (!process.env[name]) { console.error(`stopped: --ci needs ${name} (F6).`); process.exit(1); }
  }
} else withPlatformKey(new URL(import.meta.url).pathname, argv);

const run = (cmd: string, a: string[], quiet = false) => spawnSync(cmd, a, { stdio: quiet ? "pipe" : "inherit", encoding: "utf8" });
const must = (cmd: string, a: string[]) => { if (run(cmd, a).status !== 0) { console.error(`stopped: ${cmd} ${a.join(" ")} failed`); process.exit(1); } };

must(process.execPath, ["scripts/build-agent.ts", "--check"]);
must(process.execPath, ["scripts/check-agent-config.ts"]);

const help = run("ant", ["apply", "--help"], true);
if (help.error || help.status !== 0) { console.error("stopped: `ant` is not installed. Task 0 installs the pinned version (F2)."); process.exit(1); }
const lock = `claude-lock.${env}.json`;
const hasOption = String(help.stdout).includes("--lock-file");
const lockArgs = hasOption ? ["--lock-file", lock] : [];
const copyIn = () => { if (!hasOption && existsSync(lock)) copyFileSync(lock, "claude-lock.json"); };
const copyOut = () => { if (!hasOption && existsSync("claude-lock.json")) copyFileSync("claude-lock.json", lock); };

copyIn();
console.log(`The plan for ${env} (nothing is changed):`);
must("ant", ["apply", "--dry-run", ...lockArgs, folder]);
if (!args.flag("apply")) { console.log("Plan only. Add --apply to apply it."); process.exit(0); }
if (!ci) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Apply this plan to ${env}? Type yes: `);
  rl.close();
  if (answer.trim() !== "yes") { console.log("Not applied."); process.exit(0); }
}
const applied = run("ant", ["apply", "--yes", ...lockArgs, folder]);
copyOut();
process.exit(applied.status ?? 1);
