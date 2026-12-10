// Applies the sign-in server's D1 migrations to the database of one mode, on Cloudflare.
//   node ../../scripts/d1-migrate.ts --mode staging|production
// The Cloudflare CLI takes a database by its ID, not its name, so this reads the ID from
// cloudflare.config.ts for that mode and stops if it is still a placeholder. On your computer,
// npm run migrate:local applies the same files to the local copy instead.
import { execFileSync } from "node:child_process";
import { loadWorker } from "./cloudflare-config.ts";

const modeAt = process.argv.indexOf("--mode");
const mode = modeAt >= 0 ? process.argv[modeAt + 1] : undefined;
if (mode !== "staging" && mode !== "production") throw new Error("usage: d1-migrate.ts --mode staging|production");

const worker = await loadWorker("servers/auth", mode);
const db = worker.d1_databases.find((d) => d.binding === "DB");
if (!db || !/^[0-9a-f-]{36}$/.test(db.database_id) || db.database_id.startsWith("00000000")) {
  throw new Error(`servers/auth/cloudflare.config.ts has no real ${mode} database ID yet: run npx cf d1 create and paste its ID`);
}
console.log(`applying migrations/ to ${db.database_name} (${mode})`);
execFileSync("npx", ["cf", "d1", "migrations", "apply", db.database_id, "--dir", "migrations"], { stdio: "inherit" });
