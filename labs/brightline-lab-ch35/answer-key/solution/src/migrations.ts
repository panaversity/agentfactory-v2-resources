// Every migration, in order, bundled as text. Add a line when you add a file.
import m0001 from "../migrations/0001_workers.sql";
import m0002 from "../migrations/0002_seed.sql";
import m0003 from "../migrations/0003_processes.sql";
import m0004 from "../migrations/0004_platform.sql";
import m0005 from "../migrations/0005_platform_seed.sql";

export const MIGRATIONS: [string, string][] = [
  ["0001_workers", m0001],
  ["0002_seed", m0002],
  ["0003_processes", m0003],
  ["0004_platform", m0004],
  ["0005_platform_seed", m0005],
];
