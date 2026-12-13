// npm run check:agent-config (Lab 23, Tasks 2 and 6). No network and no key. It fails if:
//   1. an environment file has no networking, or uses unrestricted
//   2. a built-in tool other than read, glob and grep is on
//   3. an agent's instructions name a company in data/companies.csv or a test person
//   4. a file other than src/hosted/start-session.ts calls the platform's session-create method,
//      or anything in apps/portal/ uses startTestSession
//   5. a file in deployments/ has no budget
//   6. the connector's default is not always_ask, or a connector tool other than the four is on
// and, for decision E3, if agents/ap-worker.md's instructions are not the built ones (npm run agent:build).
// The rules themselves are in scripts/lib/agent-config.ts, and tests/agent-config.spec.ts breaks each one.
import { checkAgentConfig } from "./lib/agent-config.ts";

const failures = checkAgentConfig(".");
for (const f of failures) console.error(`FAIL ${f}`);
console.log(`check:agent-config: ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
