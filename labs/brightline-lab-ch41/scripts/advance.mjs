// npm run advance -- 3d                 moves the test clock of every conversation you started
// npm run advance -- 3d conv-7 conv-8   only these conversations
// The worker adds the time to its own clock, then runs its alarm, as if the days had passed.
import { call, parseDuration, remembered } from "./lab.mjs";

const [d, ...given] = process.argv.slice(2);
const ms = parseDuration(d);
const ids = given.length ? given : remembered();
if (!ids.length) { console.error("No conversations: start one with npm run send, or name them."); process.exit(1); }
console.log(JSON.stringify(await call(`/advance?ms=${ms}&conversations=${ids.join(",")}`, {})));
for (const id of ids) console.log(id, JSON.stringify((await call(`/c/${id}/status`)).approvals ?? []));
