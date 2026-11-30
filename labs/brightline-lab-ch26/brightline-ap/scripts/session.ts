// Start one test session on the hosted platform and print its events (Lab 23, Tasks 3 to 8).
//
//   npm run session -- --env staging --message "<text>" --budget-cents <n> [--vault <id>] [--agent <name>]
//   npm run session -- --env staging --session <id> --message "<text>"          a new message to an old session
//   npm run session -- --env staging --session <id> --raise-budget-cents <n>    raise its cap, then print on
//   ... --hold-last    stop before the last status line and wait for Enter (Task 3's prediction)
//
// Every new session goes through startTestSession (src/hosted/start-session.ts): staging only, a budget
// of 1 to 10 cents, and at most one vault, which must be a test vault. It refuses to run without
// --budget-cents. Each event is one line in the plain form of 23.3, with the real event name beside it.
import { createInterface } from "node:readline/promises";
import { startTestSession, budgetOf } from "../src/hosted/start-session.ts";
import { parseArgs } from "./lib/admin.ts";
import { eventLine, isIdle, type AnyEvent } from "./lib/session-lines.ts";
import { platform, stagingOnly, testPeople, withPlatformKey } from "./lib/platform.ts";

const argv = process.argv.slice(2);
const args = parseArgs(argv);
const env = stagingOnly(args.one("env"));
const existing = args.one("session");
const text = args.one("message");
const raise = args.one("raise-budget-cents");
const budget = args.one("budget-cents");
if (!existing && !budget) { console.error("stopped: a session needs --budget-cents <n> (1 to 10). Every run has a budget (23.5)."); process.exit(1); }
if (!existing && !text) { console.error('usage: npm run session -- --env staging --message "<text>" --budget-cents <n>'); process.exit(1); }
withPlatformKey(new URL(import.meta.url).pathname, argv);

const client = platform();
const message = (t: string) => ({ type: "user.message" as const, content: [{ type: "text" as const, text: t }] });
let id: string;
if (existing) {
  id = existing;
  if (raise) {
    // F2: the new budget must be at least one cent above the cost so far.
    const s = await client.sessions.retrieve(id);
    const spent = Math.ceil(Number(s.usage.list_cost?.amount ?? "0") * 100);
    const cents = Math.max(Number(raise), spent + 1);
    await client.sessions.update(id, { budget: budgetOf(cents) });
    console.log(`budget raised to ${cents} cents (spent so far: ${spent} cents or less)`);
  }
} else {
  const vaultId = args.one("vault");
  const vault = vaultId ? await client.vaults.retrieve(vaultId) : undefined;
  const { session } = await startTestSession(client, {
    env, agent: args.one("agent") ?? "ap-worker", budgetCents: Number(budget),
    ...(vault ? { vault: { id: vault.id, metadata: vault.metadata }, testPeople: testPeople() } : {}),
  });
  id = session.id;
}
console.log(`session ${id}`);

// F3: open the stream first, then send, then read the history and skip what was already seen.
const stream = await client.sessions.events.stream(id);
if (text) await client.sessions.events.send(id, { events: [message(text)] });
const seen = new Set<string>();
let n = 0;
const show = async (e: AnyEvent): Promise<boolean> => {
  if (!e.id || seen.has(e.id)) return false;
  seen.add(e.id);
  if (isIdle(e) && args.flag("hold-last")) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    await rl.question("Write your prediction of the stop reason, then press Enter. ");
    rl.close();
  }
  console.log(eventLine(++n, e));
  return isIdle(e) || e.type === "session.status_terminated";
};
if (!text && !raise) {
  for await (const e of client.sessions.events.list(id, { order: "asc" })) await show(e as AnyEvent);
} else {
  for await (const e of stream) if (await show(e as AnyEvent)) break;
}
