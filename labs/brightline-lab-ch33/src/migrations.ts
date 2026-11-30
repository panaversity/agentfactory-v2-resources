// Every migration in migrations/, in order, bundled as text. The local stand-in for Postgres
// (src/db.ts) applies them; on Neon, apply the same files yourself.
// Step 5: when you add migrations/0001_workers.sql, import it here and add a line.
//   import m0001 from "../migrations/0001_workers.sql";
export const MIGRATIONS: [string, string][] = [
  // ["0001_workers", m0001],
];
