# Device contract tests (Lab 42, Tasks 5 and 6)

Empty in the download. Your contract tests of 42.5 go here, written against the adapter's interface (`src/devices/adapter/`), never a driver: one suite, run for the cold room and for the blast chiller. They run in Node (the `device` project in `vitest.config.ts`), because the chiller's driver reads and writes files beside the machine.
