// The lab ships this file: a stand-in for the tote mover, a humanoid robot from a vendor, and its maker's interface
// (API.md, version 1.4). Do not change it. Its body is a position on a line and a battery; it plans its own path, a
// straight line, and waits at a zone's edge while the zone is closed. It keeps its own rules: no new job below 30 %
// battery, a job id used once, its own stop, which only a person at its panel resets.
//
//   import { createToteMover } from "../machines/tote-mover/simulator.mjs";
//   const mover = createToteMover({ now: Date.parse("2027-06-09T10:15:00+05:00"), battery: 32 });
//   await mover.api.submit_job({ job_id, tote, from, to });   // the maker's interface: submit_job, get_job, cancel_job,
//   await mover.api.get_job(job_id);                           // stop, and state (read only)
//   mover.sim.advance(Date.parse("2027-06-09T10:16:10+05:00")); // the simulator's own controls, which no driver has:
//   mover.sim.door(true); mover.sim.battery(28);               // the dispatch door, the battery, a lost report,
//   mover.sim.loseReport(job_id); mover.sim.wiredStop();       // the stop wired to the line's stop circuit
//
// Options: `rename`, the vendor's next version's words for a status (for example { waiting: "paused" }); `offset`, the
// site's time zone for the times it reports (default +05:00).

export const API_VERSION = "1.4";
export const PLACES = { "line-end": 0, "bay-1": 20, "bay-2": 36 }; // metres along the aisle; the charger is at the line end
export const ZONES = { "door-zone": { from: 30, to: 40, closedWhile: "the cold room's dispatch door is open" } };
const SPEED = 0.5;          // metres a second
const PICK_MS = 4000;       // to pick a tote up
const PUT_MS = 8000;        // to put it down
const MIN_BATTERY = 30;     // no new job below this
const STEP_MS = 100;

export function createToteMover({ now, battery = 40, rename = {}, offset = "+05:00" } = {}) {
  if (typeof now !== "number") throw new Error("createToteMover needs now, in ms since 1970");
  let t = now;
  const robot = { x: PLACES["line-end"], battery, stopped: false, job: null, phase: "idle", until: 0, carrying: null };
  const jobs = new Map();
  const queue = [];
  let doorOpen = false;
  const lost = new Set();

  const word = (status) => rename[status] ?? status;
  const iso = (ms) => {
    const sign = offset[0] === "-" ? -1 : 1;
    const m = sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6)));
    return new Date(ms + m * 60_000).toISOString().slice(0, 19) + offset;
  };
  const placeAt = (x) => Object.entries(PLACES).find(([, px]) => Math.abs(px - x) < 1e-6)?.[0] ?? null;
  /** The edge of the first closed zone between x and the target, or null. */
  const blockedAt = (from, to) => {
    if (!doorOpen) return null;
    const z = ZONES["door-zone"];
    if (to > from && from < z.from + 1e-9 && to > z.from) return z.from;
    if (to < from && from > z.to - 1e-9 && to < z.to) return z.to;
    return null;
  };
  const answer = (j) => {
    const a = { job_id: j.job_id, tote: j.tote, from: j.from, to: j.to, status: word(j.status), updated_at: iso(j.updated) };
    if (j.why) a.why = j.why;
    if (j.delivered_at) a.delivered_at = iso(j.delivered_at);
    return a;
  };
  const set = (j, status, why) => { j.status = status; j.why = why; j.updated = t; };

  function walk(target, onArrive) {
    const edge = blockedAt(robot.x, target);
    if (edge !== null && Math.abs(robot.x - edge) < 1e-6) {
      if (robot.job && robot.job.status !== "waiting") set(robot.job, "waiting", `at the door zone's edge: ${ZONES["door-zone"].closedWhile}`);
      return;
    }
    if (robot.job && robot.job.status === "waiting") set(robot.job, "moving");
    const stop = edge ?? target;
    const d = (SPEED * STEP_MS) / 1000;
    robot.x = Math.abs(stop - robot.x) <= d ? stop : robot.x + Math.sign(stop - robot.x) * d;
    if (Math.abs(robot.x - target) < 1e-6) { robot.x = target; onArrive(); }
  }

  function step() {
    if (robot.stopped) return;
    const j = robot.job;
    switch (robot.phase) {
      case "idle":
        if (queue.length) {
          robot.job = jobs.get(queue.shift());
          set(robot.job, "moving");
          robot.phase = "to-from";
        }
        return;
      case "to-from":
        return walk(PLACES[j.from], () => { robot.phase = "picking"; robot.until = t + PICK_MS; });
      case "picking":
        if (t >= robot.until) { robot.carrying = j.tote; robot.phase = "to-to"; }
        return;
      case "to-to":
        return walk(PLACES[j.to], () => { robot.phase = "putting"; robot.until = t + PUT_MS; });
      case "putting":
        if (t >= robot.until) {
          robot.carrying = null;
          j.delivered_at = t;
          set(j, "delivered");
          robot.job = null;
          robot.phase = "returning";
        }
        return;
      case "returning":
        if (queue.length) { robot.phase = "idle"; return; }
        return walk(PLACES["line-end"], () => { robot.phase = "idle"; });
    }
  }

  const api = {
    /** A job: a tote, a from, a to, and a job id the caller chooses. The same id again is the same job. */
    async submit_job(job) {
      const { job_id, tote, from, to } = job ?? {};
      if ([job_id, tote, from, to].some((x) => typeof x !== "string" || !x)) return { accepted: false, reason: "bad request: job_id, tote, from and to are needed" };
      const extra = Object.keys(job).filter((k) => !["job_id", "tote", "from", "to"].includes(k));
      if (extra.length) return { accepted: false, reason: `bad request: this interface takes no ${extra.join(", ")}` };
      if (jobs.has(job_id)) return { accepted: true, duplicate: true, ...answer(jobs.get(job_id)) };
      if (robot.stopped) return { accepted: false, reason: "stopped: only a person at the mover's panel can reset it" };
      if (robot.battery < MIN_BATTERY) return { accepted: false, reason: `battery ${robot.battery}% is below ${MIN_BATTERY}% for a new job` };
      for (const p of [from, to]) if (!(p in PLACES)) return { accepted: false, reason: `unknown place ${p}: the mover knows ${Object.keys(PLACES).join(", ")}` };
      if (from === to) return { accepted: false, reason: "from and to are the same place" };
      const j = { job_id, tote, from, to, status: "queued", why: null, updated: t, delivered_at: null };
      jobs.set(job_id, j);
      queue.push(job_id);
      return { accepted: true, ...answer(j) };
    },
    /** A job's status: queued, moving, waiting (with why), delivered (with the time), failed (with why), cancelled. */
    async get_job(job_id) {
      const j = jobs.get(job_id);
      if (!j) return { error: `no job ${job_id}` };
      if (lost.has(job_id) && j.status === "delivered") throw new Error(`timeout: no answer from the mover about ${job_id}`);
      return answer(j);
    },
    /** Cancel a job that is not delivered yet. */
    async cancel_job(job_id) {
      const j = jobs.get(job_id);
      if (!j) return { cancelled: false, why: `no job ${job_id}` };
      if (j.status === "delivered") return { cancelled: false, why: `too late: delivered at ${iso(j.delivered_at)}` };
      if (j.status === "cancelled" || j.status === "failed") return { cancelled: false, why: `already ${j.status}` };
      const qi = queue.indexOf(job_id);
      if (qi >= 0) queue.splice(qi, 1);
      if (robot.job === j) { robot.job = null; robot.phase = "returning"; robot.carrying = null; }
      set(j, "cancelled", "cancelled by the caller");
      return { cancelled: true, ...answer(j) };
    },
    /** Stop. The mover stops where it is and stays stopped; only a person at its panel resets it. */
    async stop() {
      robot.stopped = true;
      if (robot.job) { set(robot.job, "failed", "stopped"); robot.job = null; }
      for (const id of queue.splice(0)) set(jobs.get(id), "failed", "stopped");
      return { stopped: true };
    },
    /** The mover's state, read only: its battery, where it is, and whether it is stopped. */
    async state() {
      return { api: API_VERSION, battery_pct: robot.battery, place: placeAt(robot.x), x: Math.round(robot.x * 10) / 10,
        state: robot.stopped ? "stopped" : robot.job ? "busy" : "idle", job_id: robot.job?.job_id ?? null, carrying: robot.carrying, at: iso(t) };
    },
  };

  const sim = {
    /** Run the mover's clock to `to` (ms since 1970). */
    advance(to) {
      while (t + STEP_MS <= to) { t += STEP_MS; step(); }
      if (t < to) t = to;
    },
    door(open) { doorOpen = !!open; },
    battery(pct) { robot.battery = pct; },
    /** The mover's report of this job's delivery never reaches the maker's server: get_job gets no answer. */
    loseReport(job_id) { lost.add(job_id); },
    /** The line's stop circuit, wired to the mover's stop input. */
    wiredStop() { return api.stop(); },
    /** A person at the mover's panel. Not part of the interface: no software can do it. */
    panelReset(person) { if (typeof person !== "string" || !person) throw new Error("a person resets the mover at its panel"); robot.stopped = false; },
    now: () => t,
  };
  return { api, sim };
}
