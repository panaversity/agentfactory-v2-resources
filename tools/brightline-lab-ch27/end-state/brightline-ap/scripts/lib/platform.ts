// What the hosted-worker scripts share (Lab 23): the staging platform key, loaded without printing it.
//
// AGENTS.md: a key file is only ever an input to a command. So a script never opens
// .secrets/anthropic.env itself: it starts itself again as
//   node --env-file=.secrets/anthropic.env <script> <same arguments>
// and the pinned SDK reads ANTHROPIC_API_KEY from its environment. No key is ever printed.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";

export const KEY_FILE = ".secrets/anthropic.env";

/** Start this script again with the key file as an input, unless it already has been. */
export function withPlatformKey(script: string, argv: string[]): void {
  if (process.env.BRIGHTLINE_PLATFORM_KEY_LOADED === "1") return;
  if (!existsSync(KEY_FILE)) {
    console.error(`stopped: ${KEY_FILE} does not exist. Task 0 makes it, in your own terminal (F2).`);
    process.exit(1);
  }
  const r = spawnSync(process.execPath, [`--env-file=${KEY_FILE}`, script, ...argv],
    { stdio: "inherit", env: { ...process.env, BRIGHTLINE_PLATFORM_KEY_LOADED: "1" } });
  process.exit(r.status ?? 1);
}

/** The platform's client. It reads the key from the environment; this file never touches it. */
export const platform = () => new Anthropic().beta;

/** The lab's scripts work in staging only (Task 0: the production workspace is used only in Task 22). */
export function stagingOnly(env: string | undefined): "staging" {
  if (env !== "staging") { console.error("stopped: add --env staging. The lab's scripts never touch production."); process.exit(1); }
  return "staging";
}

/** The `person` column of data/test-people.csv. */
export const testPeople = (): string[] =>
  readFileSync("data/test-people.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(",")[0]);
