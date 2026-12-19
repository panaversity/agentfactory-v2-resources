// Lab 44, Task 3: the tote mover's driver (44.2). The mover is a vendor's humanoid, reached only through the maker's
// interface (machines/tote-mover/API.md, version 1.4): submit_job, get_job, cancel_job and stop. The driver gives it
// jobs (a tote, a from and a to) and reads their status back; it never sends a joint angle, a speed or a path, and
// nothing on the mover can be set. It reports only what the mover said: a status it doesn't know stays unknown, with
// the mover's word, and a job the mover never answered about is not confirmed. A new interface version is a change
// with its own contract tests: STATUS below is the one place its words are mapped.
// Behind the adapter (42.5), like the cold room and the blast chiller: describe, read, write and health go through
// adapt(), so a write is checked against the reference file first, and the reference file allows none.
import reference from "../../../machines/tote-mover/reference.yaml?raw";
import { adapt, parseReference, type Driver } from "../adapter/index";

export type JobStatus = "queued" | "moving" | "waiting" | "delivered" | "failed" | "cancelled" | "not_confirmed" | "unknown";
export type Job = { job_id: string; tote: string; from: string; to: string; status: JobStatus; why?: string; delivered_at?: string; vendor_status?: string };
export type MoverState = { state: "idle" | "busy" | "stopped" | "unknown"; at: string | null; battery_pct: number | null; stopped: boolean; job_id: string | null; api: string | null };
/** The maker's interface, as API.md describes it. */
export type MoverApi = {
  submit_job(job: { job_id: string; tote: string; from: string; to: string }): Promise<any> | any;
  get_job(job_id: string): Promise<any> | any;
  cancel_job(job_id: string): Promise<any> | any;
  stop(): Promise<any> | any;
  state(): Promise<any> | any;
};

const REF = parseReference(reference) as ReturnType<typeof parseReference> & { vendor_api: string; places?: Record<string, unknown>; zones?: Record<string, unknown> };
export const VENDOR_API = String(REF.vendor_api);
/** The vendor's words, version 1.4, to the driver's. A word that isn't here is never guessed at. */
const STATUS: Record<string, JobStatus> = { queued: "queued", moving: "moving", waiting: "waiting", delivered: "delivered", failed: "failed", cancelled: "cancelled" };
const STATES = new Set(["idle", "busy", "stopped"]);

export function toteMover({ api, now = Date.now }: { api: MoverApi; now?: () => number }) {
  const iso = (t: number) => new Date(t + 5 * 3600_000).toISOString().replace("Z", "+05:00"); // the site's time
  const driver: Driver = {
    async read() {
      const s = await api.state();
      return { at: iso(now()), values: { battery_pct: { value: s?.battery_pct ?? null, unit: "%" }, place: { value: s?.place ?? null }, state: { value: s?.state ?? null } } };
    },
    // Never reached: the adapter refuses every write, because the reference file has nothing adjustable.
    async write(name) { return { ok: false, reason: `nothing on the tote mover can be set (${name}): it takes jobs, not settings` }; },
    async health() {
      try {
        const s = await api.state();
        return String(s?.api) === VENDOR_API
          ? { online: true, reason: `answers with interface ${VENDOR_API}, the one the contract tests ran on` }
          : { online: false, reason: `answers with interface ${s?.api}; the driver was tested with ${VENDOR_API}: a new version is a change with its own tests` };
      } catch (e) {
        return { online: false, reason: `no answer from the mover (${String((e as Error).message ?? e)})` };
      }
    },
  };
  const device = adapt(driver, reference);
  // The jobs this driver gave, so a job the mover stops answering about still names its tote. Not a store: the twin is.
  const given = new Map<string, { tote: string; from: string; to: string }>();

  function job(a: any, id: string): Job {
    const g = given.get(id) ?? { tote: a?.tote, from: a?.from, to: a?.to };
    const base = { job_id: id, tote: a?.tote ?? g.tote, from: a?.from ?? g.from, to: a?.to ?? g.to };
    const status = STATUS[a?.status];
    if (!status) return { ...base, status: "unknown", vendor_status: String(a?.status), why: `the mover answered "${a?.status}", a word its interface ${VENDOR_API} doesn't have` };
    return { ...base, status, ...(a.why ? { why: String(a.why) } : {}), ...(status === "delivered" && a.delivered_at ? { delivered_at: String(a.delivered_at) } : {}) };
  }

  return {
    describe: device.describe,
    read: device.read,
    write: device.write,
    health: device.health,

    /** Give the mover a job. The caller chooses the id; the same id again is the same job. */
    async submit(j: { job_id: string; tote: string; from: string; to: string }) {
      const r = await api.submit_job({ job_id: j.job_id, tote: j.tote, from: j.from, to: j.to });
      if (!r?.accepted) return { accepted: false as const, reason: String(r?.reason ?? "the mover gave no reason") };
      given.set(j.job_id, { tote: j.tote, from: j.from, to: j.to });
      return { accepted: true as const, duplicate: !!r.duplicate, ...job(r, j.job_id) };
    },

    /** A job's status, as the mover reports it. No answer is not a delivery: it is not confirmed. */
    async job(id: string): Promise<Job> {
      try {
        const r = await api.get_job(id);
        if (r?.error) return { ...job({}, id), status: "unknown", why: String(r.error) };
        return job(r, id);
      } catch (e) {
        return { ...job({ status: "moving" }, id), status: "not_confirmed", why: `the mover did not answer about this job (${String((e as Error).message ?? e).split(":")[0]}); where the tote is, only a person's check can say` };
      }
    },

    async cancel(id: string) {
      const r = await api.cancel_job(id);
      return r?.cancelled ? { cancelled: true as const } : { cancelled: false as const, why: String(r?.why ?? "the mover gave no reason") };
    },

    /** The mover's own stop. Only a person at its panel resets it: the driver has no way to. */
    async stop() { return { stopped: !!(await api.stop())?.stopped }; },

    async state(): Promise<MoverState> {
      const s = await api.state();
      const state = STATES.has(s?.state) ? s.state : "unknown";
      return { state, at: s?.place ?? null, battery_pct: typeof s?.battery_pct === "number" ? s.battery_pct : null, stopped: state === "stopped", job_id: s?.job_id ?? null, api: s?.api ?? null };
    },

  };
}
export type ToteMover = ReturnType<typeof toteMover>;
