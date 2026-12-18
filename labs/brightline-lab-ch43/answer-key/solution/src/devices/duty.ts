// Lab 43, Task 6: the cold room's standing duty (43.4). It watches the twin, alerts once per crossing (never per
// reading) to the person who can act, puts the morning reading in the brief, records stock at risk for Sana Iqbal
// with the readings behind it, and moves nothing on its own. Its one way to act is to ask, through the same gate,
// tools and approvals as a person: at 13:00 it proposes the defrost, which waits for Kamran.
import { parse } from "yaml";
import { z } from "zod";
import reference from "../../device/cold-room.reference.yaml?raw";
import lahoreFoods from "../../duties/lahore-foods.yaml?raw";
import type { Tenant } from "./policy";

const hhmm = z.string().regex(/^\d\d:\d\d$/);
const Duty = z.object({
  owner: z.string(), company: z.string(), watches: z.object({ site: z.string(), device: z.string() }),
  tells: z.object({ on_shift: z.object({ person: z.string(), from: hhmm, to: hhmm }), after_hours: z.array(z.string()).min(1), escalate_after_min: z.number().positive() }),
  alert_when: z.object({ door_open_s: z.number().positive(), stock_at_risk: z.boolean(), offline_s: z.number().positive(), fault: z.boolean() }),
  may_do_alone: z.array(z.string()).max(0), // nothing that moves an actuator: the schema allows nothing here
  asks_before: z.literal("policy"),
  proposes: z.object({ defrost_when_coil_frosts: z.object({ minutes: z.number().int() }).optional() }),
  records: z.object({ stock_at_risk: z.object({ for: z.string(), role: z.string() }) }),
  quiet: z.object({ brief_at: hhmm, door_while_stopped: z.enum(["record", "alert"]) }),
}).strict();
export type Duty = z.infer<typeof Duty>;

const FILES: Record<string, string> = { "lahore-foods": lahoreFoods };
export function loadDuty(orgId: string): Duty {
  const text = FILES[orgId];
  if (!text) throw new Error(`no duty for ${orgId}`);
  return Duty.parse(parse(text));
}

// Stock at risk: the reference file's limit, the same one the device reports on.
const LIMITS: Record<string, number> = Object.assign({}, ...(parse(reference).limits ?? []));
const HOT_C = LIMITS.stock_at_risk_above_c, HOT_S = LIMITS.stock_at_risk_for_s;

export type Alert = { at: string; to: string; kind: "door" | "stock_at_risk" | "offline" | "fault"; text: string; escalated_from?: string };
export type StockRecord = {
  at: string; for: string; site: string;
  crossed: { above_c: number; at: string; still_above_at: string; minutes: number };
  highest: { temp_c: number; at: string }; why: string;
  stock: { item: string; kg: number }[]; stock_as_of: string;
  readings: { taken_at: string; temp_c: number }[]; decision: string;
};
type Event = { at: string; type: string; [k: string]: any };
type GateLike = { request(tenant: Tenant, kind: "defrost", args: { minutes: number }, reason: string): Promise<unknown> };
type TwinLike = { snapshot(): Promise<{ devices: Record<string, { online: boolean }> }> };
type Stock = { site: string; as_of: string; lines: { item: string; kg: number }[] };

const minuteOfDay = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const floorMinute = (iso: string) => `${iso.slice(0, 17)}00${iso.slice(19)}`;
const ms = Date.parse;
const c1 = (x: number) => `${x.toFixed(1)} °C`;

export function createDuty({ duty, gate, twin, stock }: { duty: Duty; gate: GateLike; twin?: TwinLike; stock: Stock; now?: () => number }) {
  const alerts: Alert[] = [];
  const records: StockRecord[] = [];
  const brief: string[] = [];
  const readings: { taken_at: string; temp_c: number }[] = [];
  const st = {
    door: "shut", doorSince: null as string | null, doorAlert: null as Alert | null, escalated: false,
    stop: "clear", stopSince: null as string | null, stopBy: null as string | null, doorWhileStopped: null as string | null,
    hotSince: null as string | null, recorded: false, offlineSince: null as string | null, offlineAlerted: false,
  };
  const owner: Tenant = { orgId: duty.company, siteId: duty.watches.site, agent: "brightline-worker", person: duty.owner };

  /** The person who can act now: whoever is on shift, or the first after-hours name. */
  const recipient = (at: string) => {
    const m = minuteOfDay(at), s = duty.tells.on_shift;
    return m >= hm(s.from) && m < hm(s.to) ? s.person : duty.tells.after_hours[0];
  };
  const alert = (at: string, kind: Alert["kind"], text: string) => {
    const a: Alert = { at, to: recipient(at), kind, text };
    alerts.push(a);
    return a;
  };

  function door(e: Event) {
    if (e.door === undefined || e.door === st.door) return;
    st.door = e.door;
    if (e.door === "open") {
      st.doorSince = e.at;
      if (st.stop === "latched") st.doorWhileStopped ??= e.at;
    } else { st.doorSince = null; st.doorAlert = null; st.escalated = false; }
  }
  function stop(e: Event) {
    if (e.type === "button" && e.button === "stop") { st.stopSince ??= e.at; st.stopBy = e.by ?? null; }
    if (e.stop === undefined) return;
    if (e.stop === "latched" && st.stop !== "latched") st.stopSince ??= e.at;
    if (e.stop === "clear") { st.stopSince = null; st.stopBy = null; st.doorWhileStopped = null; }
    st.stop = e.stop;
  }

  /** Check the timers on every event: the door, and its escalation after hours. One alert per crossing. */
  function timers(at: string) {
    if (st.doorSince && ms(at) - ms(st.doorSince) >= duty.alert_when.door_open_s * 1000) {
      if (st.stop === "latched" && duty.quiet.door_while_stopped === "record") return; // the person servicing it is there
      if (!st.doorAlert) st.doorAlert = alert(at, "door", `The cold room's door has been open since ${st.doorSince.slice(11, 16)}`);
      else if (!st.escalated && st.doorAlert.to === duty.tells.after_hours[0] && recipient(at) !== duty.tells.on_shift.person
        && ms(at) - ms(st.doorAlert.at) >= duty.tells.escalate_after_min * 60_000) {
        st.escalated = true; // not opened in time: the same alert, to the second name
        alerts.push({ ...st.doorAlert, at, to: duty.tells.after_hours[1] ?? st.doorAlert.to, escalated_from: st.doorAlert.to });
      }
    }
  }

  function reading(e: Event) {
    const t = Number(e.temp_c);
    readings.push({ taken_at: e.at, temp_c: t });
    if (e.at.slice(11, 16) === duty.quiet.brief_at) brief.push(`${duty.quiet.brief_at} cold room ${c1(t)}, door ${e.door ?? st.door}: as it should be`);
    if (t > HOT_C) {
      st.hotSince ??= e.at;
      if (!st.recorded && ms(e.at) - ms(st.hotSince) >= HOT_S * 1000) {
        st.recorded = true;
        records.push(stockAtRisk(e.at));
        if (duty.alert_when.stock_at_risk) alert(e.at, "stock_at_risk", `Stock at risk: above ${c1(HOT_C)} since ${st.hotSince.slice(11, 16)}. Recorded for ${duty.records.stock_at_risk.for}`);
      }
    } else { st.hotSince = null; st.recorded = false; }
  }

  function stockAtRisk(at: string): StockRecord {
    const since = st.hotSince!;
    const from = floorMinute(st.stopSince && ms(st.stopSince) < ms(since) ? st.stopSince : new Date(ms(since) - 30 * 60_000).toISOString());
    const behind = readings.filter((r) => ms(r.taken_at) >= ms(from) && ms(r.taken_at) <= ms(at));
    const hot = readings.filter((r) => ms(r.taken_at) >= ms(since) && ms(r.taken_at) <= ms(at));
    const top = hot.reduce((a, b) => (b.temp_c > a.temp_c ? b : a));
    const why: string[] = [];
    if (st.stopSince) why.push(`Stop latched at ${st.stopSince.slice(11, 16)}${st.stopBy ? ` by ${st.stopBy}` : ""}; the fan stopped`);
    if (st.doorWhileStopped) why.push(`door open from ${st.doorWhileStopped.slice(11, 16)} while stopped`);
    const r = duty.records.stock_at_risk;
    return {
      at, for: `${r.for}, ${r.role}`, site: stock.site,
      crossed: { above_c: HOT_C, at: since, still_above_at: at, minutes: Math.round((ms(at) - ms(since)) / 60_000) },
      highest: { temp_c: top.temp_c, at: top.taken_at }, why: why.join("; ") || "the room passed the limit",
      stock: stock.lines.map((l) => ({ ...l })), stock_as_of: stock.as_of, readings: behind,
      decision: `For ${r.for} to decide. The worker has not written off or released anything.`,
    };
  }

  return {
    alerts, records,
    brief: () => [...brief],
    /** One event from the twin. The duty notices, records and asks; it never moves anything itself. */
    async observe(e: Event) {
      if (e.type === "twin") { door({ ...e, ...e.reported }); stop({ ...e, ...e.reported, type: "state" }); }
      if (e.type === "reading" || e.type === "state") { door(e); stop(e); }
      if (e.type === "button") stop(e);
      if (e.type === "reading") reading(e);
      if (e.type === "coil" && e.frost && duty.proposes.defrost_when_coil_frosts) {
        const why = e.note ?? "Frost on the coil";
        await gate.request(owner, "defrost", { minutes: duty.proposes.defrost_when_coil_frosts.minutes }, why);
      }
      timers(e.at);
      if (twin && duty.alert_when.offline_s) {
        const online = (await twin.snapshot()).devices?.[duty.watches.device]?.online ?? true;
        if (online) { st.offlineSince = null; st.offlineAlerted = false; }
        else {
          st.offlineSince ??= e.at;
          if (!st.offlineAlerted && ms(e.at) - ms(st.offlineSince) >= duty.alert_when.offline_s * 1000) {
            st.offlineAlerted = true;
            alert(e.at, "offline", `The cold room has been offline since ${st.offlineSince.slice(11, 16)}`);
          }
        }
      }
    },
  };
}
