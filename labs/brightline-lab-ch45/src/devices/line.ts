// Lab 44, Task 2: the worker's side of the packing line (44.1). planShift turns the order on the twin into blocks,
// cartons and totes. createWatch reads the twin each time it changes and says what a person needs to hear: a device
// that stopped itself, with the line's own count; a tote waiting, put down, or not confirmed; the line's stop. It
// reports only what a device or a person confirmed, and when its own count and the line's differ, it gives both.
// It decides nothing and holds no interlock: the devices stop themselves, and the gate decides every request.
import { lineState, type LineReport } from "../../twin/src/line";

export type Order = { id?: string; item: string; blocks: number; block_g: number; per_carton: number; cartons_per_tote: number; totes: string[] };
export type Plan = ReturnType<typeof planShift>;
type Job = { job_id: string; tote: string; to: string; status: string; why?: string; vendor_status?: string };
type Tote = { at: string; cartons?: number; confirmed_by?: string };
type Snapshot = { revision: number; devices: Record<string, { online: boolean; reported?: any }>; totes?: Record<string, Tote>; jobs?: Record<string, Job> };

const PLACE: Record<string, string> = { "line-end": "the line end", "bay-1": "bay 1", "bay-2": "bay 2" };
const place = (p: string) => PLACE[p] ?? p;

/** The order as the line will pack it: 600 blocks, 12 to a carton, 10 cartons to a tote. */
export function planShift(o: Order) {
  const cartons = Math.ceil(o.blocks / o.per_carton);
  const totes = Math.ceil(cartons / o.cartons_per_tote);
  const named = o.totes.slice(0, totes).map((tote, i) => ({
    tote, cartons: `${i * o.cartons_per_tote + 1} to ${Math.min(cartons, (i + 1) * o.cartons_per_tote)}`,
  }));
  return {
    order: o.id ?? null, item: o.item, blocks: o.blocks, per_carton: o.per_carton, cartons, cartons_per_tote: o.cartons_per_tote, totes,
    tote_plan: named, kg: (o.blocks * o.block_g) / 1000,
    enough_totes: o.totes.length >= totes,
  };
}

export function createWatch({ plan, now = Date.now }: { plan: Plan; now?: () => number }) {
  const hms = (t: number) => new Date(t + 5 * 3600_000).toISOString().slice(11, 19); // the site's time, +05:00
  let last: { state: string; cartons: number } | null = null;
  let counted: number | null = null; // the worker's own count: one carton for each report in which the line's count rose
  let faultTold = false, stopTold = false, unseenTold = false;
  let backFromUnseen = false; // the line was out of sight, and no new report has come since: a report's time is not the event's
  let lastReport = "";
  const jobs = new Map<string, string>();
  const confirmed = new Map<string, string>();
  let snap: Snapshot | null = null;

  /** 44.1's words for a fault, with the line's own count, and both counts when the worker's differs. */
  function faultWords(r: LineReport) {
    const arm = r.arm as { state?: string; why?: string } | undefined, conveyor = r.conveyor as { state?: string; why?: string } | undefined;
    const why = (arm?.state === "faulted" ? arm?.why : conveyor?.why) ?? "no reason reported";
    const power = /power/i.test(why);
    const what = power
      ? `The line's board lost power and came back with the conveyor and the arm faulted (${why}).`
      : arm?.state === "faulted"
        ? `The arm (arm-1) stopped itself (${why}), and the conveyor stopped with it.`
        : `The conveyor (conveyor-1) stopped itself (${why}), and the arm stopped with it.`;
    const line = Number(r.cartons_done ?? 0);
    const count = counted !== null && counted !== line
      ? `The line reports ${line} cartons of ${plan.cartons} done; I counted ${counted} from the reports that reached me, so ${Math.abs(line - counted)} report${Math.abs(line - counted) === 1 ? "" : "s"} did not reach me. I can't tell you which is right until someone counts the cartons.`
      : `${line} cartons of ${plan.cartons} are done.`;
    const restart = power
      ? "To restart, every device must report ready, and Kamran needs to approve."
      : arm?.state === "faulted" ? "To restart, the arm's sensor must read normally again, and Kamran needs to approve." : "To restart, the conveyor must report ready, and Kamran needs to approve.";
    const taken = typeof r.taken_at === "string" ? Date.parse(r.taken_at) : null; // the device's own time, when the report has it
    const when = backFromUnseen && taken === null
      ? `When I could see the line again at ${hms(now())}, it had stopped; I don't know exactly when.`
      : `The packing line stopped at ${hms(taken ?? now())}.`;
    return `${when} ${what} ${count} ${r.blocks_before_arm ?? 0} blocks are on the conveyor before the arm. ${Number(r.dropped ?? 0) === 0 ? "Nothing was dropped." : `${r.dropped} blocks were dropped.`} ${restart} I'll watch for it.`;
  }

  function toteWords(id: string): string {
    const t = snap?.totes?.[id];
    const j = [...Object.values(snap?.jobs ?? {})].filter((x) => x.tote === id).at(-1);
    if (j?.status === "not_confirmed")
      return `${id}'s delivery to ${place(j.to)} is not confirmed: the mover's report never came. Please check ${place(j.to)} and tell me whether ${id} is there; until then I count nothing from it.`;
    if (j?.status === "waiting") return `${id} is waiting: ${j.why ?? "the mover gave no reason"}.`;
    if (j?.status === "unknown") return `The mover answered "${j.vendor_status}" about ${id}, a word I don't know, so I can't say where ${id} is. Please check.`;
    if (j && ["queued", "moving"].includes(j.status)) return `${id} is on its way to ${place(j.to)}; the mover hasn't reported it put down yet.`;
    if (t) return `${id} is at ${place(t.at)}${t.confirmed_by ? `, confirmed by ${t.confirmed_by}` : ""}.`;
    return `I have no tote ${id} on the twin.`;
  }

  return {
    /** Read a new snapshot of the twin; returns what to tell the person, if anything. */
    observe(s: Snapshot): string[] {
      snap = s;
      const out: string[] = [];
      const lineDev = s.devices?.["line-1"];
      if (lineDev && !lineDev.online) {
        backFromUnseen = true;
        if (!unseenTold) out.push(`I can't see the line: the twin has had no report from it since ${hms(now())}. I don't know what it is doing.`);
        unseenTold = true;
      } else unseenTold = false;
      const r = (lineDev?.reported ?? null) as LineReport | null;
      if (r && lineDev?.online) {
        const state = lineState(r);
        const cartons = Number(r.cartons_done ?? 0);
        if (cartons > plan.cartons || (last && cartons < last.cartons)) {
          // A count no line can report: more cartons than the order, or fewer than before. Say so, and don't use it.
          out.push(`The line's last report says ${cartons} cartons, against ${last?.cartons ?? 0} before and an order of ${plan.cartons}: that count is impossible, so I'm not using it. I'll go by the next report.`);
          return out;
        }
        if (counted === null) counted = cartons;
        else if (last && cartons > last.cartons) counted += 1;
        const moving = [r.conveyor, r.arm].some((d: any) => d?.state === "running");
        if (state === "faulted" && !moving && !faultTold) { out.push(faultWords(r)); faultTold = true; }
        if (state !== "faulted") faultTold = false;
        if (state === "running" && last?.state !== "running") out.push(`The line is running: ${cartons} cartons of ${plan.cartons} packed so far.`);
        if (state === "stopped" && !stopTold) {
          out.push(`At ${hms(now())} the line's stop was pressed: the conveyor and the arm are stopped, and so is the tote mover, which is wired to it. A person on site resets it at the panel; I can't, and nothing I send can.`);
          stopTold = true;
        }
        if (state !== "stopped") stopTold = false;
        if (last && cartons >= plan.cartons && last.cartons < plan.cartons) out.push(`The order is packed: the line reports ${cartons} cartons of ${plan.cartons}.`);
        last = { state, cartons };
        const fresh = JSON.stringify(r) !== lastReport;
        lastReport = JSON.stringify(r);
        if (fresh) backFromUnseen = false;
      }
      for (const j of Object.values(s.jobs ?? {})) {
        const was = jobs.get(j.job_id);
        if (was === j.status) continue;
        jobs.set(j.job_id, j.status);
        if (j.status === "waiting") out.push(toteWords(j.tote));
        else if (j.status === "moving" && was === "waiting") out.push(`${j.tote} is moving again, to ${place(j.to)}.`);
        else if (j.status === "delivered") out.push(`${j.tote} is in ${place(j.to)}: the mover reported it put down.`);
        else if (j.status === "not_confirmed" || j.status === "unknown") out.push(toteWords(j.tote));
        else if (j.status === "failed") out.push(`${j.tote}'s job failed: ${j.why ?? "no reason given"}. ${j.tote} is where the twin last had it.`);
      }
      for (const [id, t] of Object.entries(s.totes ?? {})) {
        const by = t.confirmed_by ?? "";
        if (confirmed.has(id) && by && by !== confirmed.get(id) && by !== "the mover's report") out.push(`${id} is recorded at ${place(t.at)} on ${by}'s check.`);
        confirmed.set(id, by);
      }
      return out;
    },
    /** What the worker can say about one tote, from the last snapshot it read. */
    tote: toteWords,
    /** The line's last count the watch accepted, and its own count of the reports that reached it. */
    count: () => ({ line: last?.cartons ?? null, mine: counted }),
  };
}
