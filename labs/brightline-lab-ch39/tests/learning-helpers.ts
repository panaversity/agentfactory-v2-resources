// Lab 36 test helpers. The lab ships this file, next to the helpers from Labs 33 to 35.
import { env } from "cloudflare:test";
import { as, createWorker, sql, USERS } from "./platform-helpers";
import { sleep } from "./helpers";

export { as, sql, USERS };
export const coordinatorOf = (workerId: string): any => env.COORDINATOR.getByName(`coordinator-${workerId}`);

/** An Acme AP worker on the Lab 36 contract (with learning rules), with the month of recorded work loaded. */
export async function learningWorker(id: string, opts: { load?: boolean } = {}) {
  await createWorker(USERS.acmeManager, id, "ap-rc-4-acme");
  if (opts.load !== false) await learn(USERS.acmeManager, id, "load-month", {});
  return id;
}

/** Call a learning route as a signed-in user. */
export async function learn(user: string, workerId: string, path: string, body?: unknown) {
  const r = await as(user, `/learning/${workerId}/${path}`, body);
  return r.body;
}

/** Wait for a Workflow instance (dreaming or evaluation) to finish, and return its output. */
export async function finished(binding: Workflow, id: string, ms = 20_000) {
  const inst = await binding.get(id);
  for (let t = 0; t < ms; t += 50) {
    const s: any = await inst.status();
    if (s.status === "complete") return s.output;
    if (s.status === "errored" || s.status === "terminated") throw new Error(`${id}: ${s.status} ${JSON.stringify(s.error)}`);
    await sleep(50);
  }
  throw new Error(`${id} did not finish`);
}

/** Run dreaming once, then wait for every evaluation it started. Returns the run's output. */
export async function dreamAndEvaluate(workerId: string, runId: string, model?: string) {
  await env.DREAMING.create({ id: runId, params: { workerId, runId, model } });
  const out: any = await finished(env.DREAMING, runId);
  for (const e of out.evaluations ?? []) await finished(env.EVALUATE, e);
  return out;
}

/** Evaluate one candidate and wait for the report. */
export async function evaluate(workerId: string, candidateId: string, run = "") {
  const id = `eval-${candidateId.replace(/[^A-Za-z0-9_-]/g, "-")}${run}`;
  await env.EVALUATE.create({ id, params: { candidateId, workerId } });
  return finished(env.EVALUATE, id);
}

/** Candidates by their short name (the part before the dot), with their state. */
export async function candidatesOf(workerId: string) {
  const rows = await sql(`select id, kind, state, author_model, body from candidates where worker_id = $1 order by id`, [workerId]);
  return Object.fromEntries(rows.map((r: any) => [r.id.split(".")[0], { ...r, body: JSON.parse(r.body) }]));
}
