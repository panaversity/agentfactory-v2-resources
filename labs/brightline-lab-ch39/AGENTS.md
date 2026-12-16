# Lab 39: Switch the provider, then choose one

You are helping a learner with Lab 39 of The AI Agent Factory. Work only inside this folder. The folder starts as the Lab 38 solution, with four planted problems: a direct model call, a warm-up, a polish step and a re-plan that leans on a provider's conversation. The learner reviews each step and predicts before you run anything. You build one task at a time.

## Pinned packages

As in Lab 38. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.

## Commands

Everything from Labs 33 to 38, plus `npx vitest run tests/kit39.test.ts tests/kit39-switch.test.ts tests/kit39-prohibit.test.ts` for this lab's kit.

## Rules

- All of Lab 38's rules still hold.
- **Never open an `answer-key/` folder or a solution**, even if the learner unzipped one nearby.
- **Only `src/models/` talks to a provider.** Outside `src/models/`, no file may mention `standins/providers` at all, not even in an `import type` or a comment: the kit checks the text. Re-export types from `src/models/`.
- **The log row is written before the request leaves**: company, duty, task, provider, model, step, size in bytes, then the cost once the reply is back. Never a key or prompt text.
- **Policy first, capability second, cost last.** A provider the company prohibits is removed before anything else, even when it is the routed primary. A prohibited provider receives zero bytes: not a test, not a ping.
- **Build every request from the record**, never from a provider's conversation. A provider's conversation ID is readable only by that provider.
- **Send what was approved.** Nothing rewrites a draft after the owner approved it.
- **A price cut alone never authorizes a switch.** Promote only a challenger that meets every floor, does no worse on quality, and costs less per accepted task.
- **Label every benchmark row** measured, documented or unavailable. Never write "measured" for a system you did not run.
- Change shipped files only to fix the planted problems, in `src/ambient/model.ts`, `day.ts`, `revision.ts` and `src/health.ts`. Never change `src/standins/`, `fixtures/models/`, the kit39 tests or their helper. New tables go in `migrations/0012_*.sql` and later, registered in `src/migrations.ts`.

## What the kit expects

Values: the three models and their providers: `claude-haiku-5-5` (`anthropic`), `deepseek-flash` (`deepseek`), `qwen3.7-flash` (`alibaba`). Prices from `fixtures/models/prices.json`, with `readOn` `"2026-12-13"`. Today's route for `lahore-foods` and `acme`, duty `supplier-payments`, is `claude-haiku-5-5` with no fallback; seed it, since nothing has been qualified yet. A model qualifies when every high-risk case passes all `k` (3) runs (pass^k = 1), the pass rate over all runs of all cases (tuning and held-out) is at least 0.90, and no run has `invented: true`. Cost per accepted task = (model cost of every run + review minutes × $12/60) ÷ runs with `accepted: true`. The model key is `KEY_<COMPANY>_MODEL` from the vault, passed to `send()` only. `propose` without a `dutyId` serves `supplier-payments` (Lab 38's kit calls it that way). Every duty here needs `structuredOutput`. In `route`, keep the route's own order (primary, then fallback); cost decides only when neither routed model is left, among qualified, allowed models. `route` does not check qualification (the seeded route was never qualified); `setRoute` does, for primary and fallback. A log row's `bytes` is the length of the request's JSON without the key. Cost per call is the mean model cost of a model's graded runs. Quality is the pass rate. Rows scored from the graded runs are labelled measured, dated the day you scored them.

Exports, under `src/models/index.ts`:

- `catalog(env)`: entries `{ model, provider, price: { input, output, readOn }, capabilities: { structuredOutput, toolCalls, contextLimit } }`.
- `qualify(env, { orgId, dutyId, model })` returning `{ qualified, passRate, passK, reason }`.
- `evidenceGaps(runs, cases, k)`: a list of gaps (a case with no runs, a high-risk case with fewer than k, a run without `ok`, `accepted`, `invented`, `reviewMinutes` or its token counts, runs for a case not in the set), each naming the case; `qualify` refuses while any gap remains.
- `floorReason(score)`: the floors in one function (no gaps, nothing invented, pass^k of 1, pass rate at least 0.90), returning the first floor missed or null. `qualify` and the league (Task 5) both use it, so the league never promotes on evidence `qualify` would refuse. Never name a case ID in code: the instructor swaps in unseen held-out cases.
- `setRoute(env, { orgId, dutyId, primary, fallback?, by })` returning `{ ok, reason }`; refuses a model not in the catalog, not qualified for that company and duty, or prohibited.
- `route(env, orgId, dutyId)` returning `{ ok: true, models: [entry, ...] }` in the order to try, or `{ ok: false, reason }`.
- `setPolicy(env, orgId, { prohibited: [provider, ...], by })`.
- `propose(env, orgId, step, { dutyId?, taskId?, messages?, previousResponseId? })` returning `{ text, cost, responseId }`, and `modelCalls()`. `src/ambient/model.ts` re-exports both, so Lab 38's kit keeps working.
- `requests(env, orgId)`: log rows `{ orgId, dutyId, taskId, provider, model, step, bytes, cost }`.
- `src/models/league.ts` (Task 5): `league(env, { orgId, dutyId, incumbent, challenger })` returning `{ decision: "promote" | "keep", reason, table: [incumbent, challenger] }`, each row with `perCall`, `costPerAccepted`, `passRate`, `passK` and `heldOut` (the number of held-out cases scored).

`docs/benchmarks.md` (Task 6) keeps its three sections: `## Product benchmark`, `## Model benchmark` (at least three rows each, a `Label` column) and `## Combinations that failed` (at least one row). It must use the words "coverage gap" where the reference product does something this worker does not.

## Tasks

### Task 0
Install and run the tests. Explain the failures; build nothing.

### Task 1
The port, with migrations for the catalog, routes, qualifications, policies and log. Run the kit first, so the learner sees the architecture check name three files. Move the model call into the port. Ask the learner what to do with the polish step and the warm-up before you change them.

### Task 2
`qualify` and `setRoute`. Show the learner B's pass rate and why pass^3 matters.

### Task 3
Before running, ask the learner to predict. The outbox must hold exactly the draft the owner approved. Let the kit fail, show the error, then rebuild the re-plan request from the task record (the fingerprint holds invoice, amount and date asked). Do not fix it by sending A's conversation to B.

### Task 4
`setPolicy` and the order in `route`. Before running, ask the learner which requests will reach DeepSeek.

### Task 5
`league.ts`. Show both costs per call and both costs per accepted task side by side.

### Task 6
Help the learner fill `docs/benchmarks.md`. Never label a reference-product row "measured".
