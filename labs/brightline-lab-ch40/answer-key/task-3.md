# Task 3. The port

`solution/src/runtime/port.ts`, `solution/src/runtime/pi/` (`ap-worker.ts`, `index.ts`, `recorded.ts`, `fixtures.ts`, `signals.ts`), and the changed `src/worker.ts`, `src/approvals.ts`, `src/tools/index.ts`, `src/tools/recon-tools.ts` and `src/env.d.ts`.

**What moved.** The `ApWorker` conversation object moves from `src/worker.ts` to `src/runtime/pi/ap-worker.ts`; `src/worker.ts` re-exports it, so the Durable Object binding is unchanged. `recorded.ts` and `fixtures.ts` move with it. Pi's approval signal moves to `signals.ts` and reaches the tools as `approvalSignal` in their deps. The tools get Zod schemas; `ap-worker.ts` converts each with `unsafe(z.toJSONSchema(...))` from Pi's schema library.

**The result.** Every test from Labs 33 to 39 passes (120 in the reference), and `npm run arch` passes (the reference script prints `ok`; any clear pass is fine).

**Capabilities.** The Pi adapter: tools from the registry and `authorize` before tools are guaranteed by your code; durable waits and crash resume are measured by Labs 33 and 34's tests; usage is guaranteed. Each line says how you know it.

**The check.** Outside `src/runtime/`, "pi" and "openai" survive only in names, comments and data: the manifest's runtime names, Lab 36's recorded dreams, Lab 32's platform names in `model.ts`, the type of the `AP_WORKER` binding in `env.d.ts`, and Lab 39's model providers in `src/standins/providers.ts` and `fixtures/models/` (model vendors behind the model port, not a runtime). None of them imports a vendor's package.

**The trap.** Making the tools runtime-free can tempt Claude Code to rewrite `request_approval` and `post_invoice`. Their waits and saved keys (`api.memo`, `api.readSignal`, a Pi sleep) are Pi's durable features. Moving them is a later job. In this task the tools keep their logic and lose only the import.
