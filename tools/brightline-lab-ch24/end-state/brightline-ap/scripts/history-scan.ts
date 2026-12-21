// Fail if a session's history holds anything shaped like a sign-in token (Lab 23, Task 9).
//
//   npm run history:scan -- --env staging --session <id>
//
// Prints only the ids of the events it flags, never their text.
import { parseArgs } from "./lib/admin.ts";
import { flaggedEvents } from "./lib/history-scan.ts";
import { platform, stagingOnly, withPlatformKey } from "./lib/platform.ts";

const argv = process.argv.slice(2);
const args = parseArgs(argv);
stagingOnly(args.one("env"));
const session = args.one("session");
if (!session) { console.error("usage: npm run history:scan -- --env staging --session <id>"); process.exit(1); }
withPlatformKey(new URL(import.meta.url).pathname, argv);

const events: { id?: string }[] = [];
for await (const e of platform().sessions.events.list(session, { order: "asc" })) events.push(e);
const flagged = flaggedEvents(events);
console.log(`${events.length} events read, ${flagged.length} flagged`);
for (const id of flagged) console.log(`flagged: ${id}`);
process.exit(flagged.length ? 1 : 0);
