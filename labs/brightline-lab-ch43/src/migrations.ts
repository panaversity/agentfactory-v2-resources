// Every migration, in order, bundled as text. Add a line when you add a file.
import m0001 from "../migrations/0001_workers.sql";
import m0002 from "../migrations/0002_seed.sql";
import m0003 from "../migrations/0003_processes.sql";
import m0004 from "../migrations/0004_platform.sql";
import m0005 from "../migrations/0005_platform_seed.sql";
import m0006 from "../migrations/0006_learning.sql";
import m0007 from "../migrations/0007_learning_seed.sql";
import m0008 from "../migrations/0008_standins.sql"; // Lab 38 ships this one
import m0009 from "../migrations/0009_ambient.sql";
import m0010 from "../migrations/0010_ambient_seed.sql";
import m0011 from "../migrations/0011_conversation.sql";
import m0012 from "../migrations/0012_models.sql";
import m0013 from "../migrations/0013_models_seed.sql";
import m0014 from "../migrations/0014_bricks.sql";
import m0015 from "../migrations/0015_runtime_runs.sql"; // Lab 40, Task 9

export const MIGRATIONS: [string, string][] = [
  ["0001_workers", m0001],
  ["0002_seed", m0002],
  ["0003_processes", m0003],
  ["0004_platform", m0004],
  ["0005_platform_seed", m0005],
  ["0006_learning", m0006],
  ["0007_learning_seed", m0007],
  ["0008_standins", m0008],
  ["0009_ambient", m0009],
  ["0010_ambient_seed", m0010],
  ["0011_conversation", m0011],
  ["0012_models", m0012],
  ["0013_models_seed", m0013],
  ["0014_bricks", m0014],
  ["0015_runtime_runs", m0015],
];
