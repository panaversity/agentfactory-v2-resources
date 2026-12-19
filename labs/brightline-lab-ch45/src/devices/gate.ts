// Lab 43, Task 3: the gate (43.2), check 1 of three. Every request from a device tool comes here, and the gate
// decides before anything moves, in this order, the first refusal winning:
//   1 who        the agent, person and company from the sign-in, under the owner's policy
//   2 stop       a latched stop refuses every actuator request
//   3 limit      the reference file's limits, at the twin's reported state, read at the moment of deciding
//   4 freshness  the revision the request was decided on is the current one, the device is online, it hasn't expired
//   5 approval   if the policy says so, a person's signed approval of exactly this request on this revision (43.3)
// It reads the twin every time it decides, never a copy, and decides on one revision: if the revision changes before
// the command is accepted, it starts again. Every decision goes into the twin's audit with its check, rule and value.
// The twin (check 2) and the device (check 3) check again: the device being right doesn't make the gate right.
//
// Lab 44 adds the packing line and the tote mover (44.1, 44.2) to the same gate, in the same order: a start of the line
// passes only when every device on it reports ready, and needs Kamran's approval after a fault; a tote move is a job
// (a tote, where the twin says it is, and a named place), refused below the mover's 30 % battery; a delivery the
// mover never reported is recorded only on a person's check. The line's stop and the mover's stop refuse every
// request to move, and nothing here resets either: a person does, on site.
//
// The gate holds no key. It verifies people's signatures with their public keys, and a resume after a stop only
// passes through it on its way to the twin and the device, which check it again.
import reference from "../../device/cold-room.reference.yaml?raw";
import { checkLimits, limitsFromReference } from "../../twin/src/limits";
import { ApprovalBody, RESUME_MAX_LIFE_MS, ResumeBody, Signed, verify } from "../../twin/src/evidence";
import { parse } from "yaml";
import moverReference from "../../machines/tote-mover/reference.yaml?raw";
import { lineState, notReady, type LineReport } from "../../twin/src/line";
import { LINE_KINDS, loadPolicy, whoMayAsk, type Kind, type Site, type Tenant } from "./policy";
import { planShift } from "./line";

export type { Tenant, Site, Kind };
const LIMITS = limitsFromReference(reference);
const DEVICE = LIMITS.device;
const COMMAND_LIFE_MS = 60_000; // a passed command must reach the device within a minute, or it expires
const PHONE_SKEW_MS = 30_000;
const TRIES = 3; // the revision may change while the gate decides; it starts again, a few times at most

export type Reported = { taken_at?: string; temp_c?: number; door?: string; compressor?: string; fan?: string; stop?: string };
export type Snapshot = {
  name?: string | null;
  revision: number;
  devices: Record<string, { online: boolean; reported?: Reported | null; desired?: Record<string, unknown>; resume_list?: { person: string; name: string }[] }>;
};
/** What the gate needs of the twin: the twin's own RPC methods (twin/src/site.ts), or the kit's stand-in. */
export type TwinPort = {
  snapshot(): Promise<Snapshot>;
  command(c: { id: string; device: string; target: string; value: unknown; decided_on_revision: number; expires_at: string; approval?: Signed }): Promise<{ accepted: boolean; reason?: string; revision: number }>;
  record(decision: Record<string, unknown>): Promise<void>;
  resume(signed: Signed): Promise<{ accepted: boolean; reason?: string }>;
};
/** People's public keys (base64 SubjectPublicKeyInfo), enrolled by the owner. Never a private key. */
export type KeyBook = { publicKey(person: string): string | null | Promise<string | null> };

export type ApprovalRequest = {
  request_id: string; kind: Kind; args: Record<string, unknown>;
  request: string; why: string; effect: string; room_now: string; revision: number; expires_at: string; approvers: string[];
};
export type Status = { request_id?: string; request?: { kind: string; args: Record<string, unknown> } } & (
  | { status: "refused"; check: number; name: string; rule: string; value: unknown; reason: string; offer?: { condition: string; text: string }; can_clear?: string[] }
  | { status: "waiting_for_approval"; approval: ApprovalRequest }
  | { status: "waiting_for_condition"; condition: string }
  | { status: "passed"; command_id: string; revision: number; job_id?: string }
);
type Options = { wait?: boolean; revision?: number; expires_at?: string };
type Waiting = {
  id: string; tenant: Tenant; kind: Kind; args: Record<string, unknown>; reason: string;
  condition?: { below_c: number; text: string };
  approval?: ApprovalRequest;
};

const NAMES = ["", "who", "stop", "limit", "freshness", "approval"];

// Lab 44: the line and the tote mover. The mover's rules come from its reference file, as the cold room's do.
const MOVER = (() => {
  const ref = parse(moverReference);
  const limits = Object.assign({}, ...(ref.limits ?? []));
  return { device: String(ref.device), places: Object.keys(ref.places ?? {}), totes: (ref.totes ?? []) as string[], minBattery: Number(limits.new_job_min_battery_pct) };
})();
export const TOTES = MOVER.totes;
export const PLACES = MOVER.places;
const LINE = "line-1";
const YARD = "yard"; // the twin's record of where the totes are, which a person's check updates
const OPEN_JOB = new Set(["queued", "moving", "waiting", "not_confirmed", "unknown"]);
const isLine = (k: string) => (LINE_KINDS as readonly string[]).includes(k);
type Job = { job_id: string; tote: string; from?: string; to: string; status: string; why?: string };
type LineSnapshot = { revision: number; order?: any; totes?: Record<string, { at: string; cartons?: number; job?: Job }>; jobs?: Record<string, Job>; stock?: { item: string; kg: number }[];
  devices: Record<string, { online: boolean; reported?: any }> };
const lineNow = (r: LineReport | null | undefined) =>
  r ? `line ${lineState(r)}: ${r.cartons_done ?? 0} cartons of ${Math.ceil(Number(r.order_blocks ?? 0) / Number(r.per_carton ?? 12))}, ${r.blocks_before_arm ?? 0} blocks before the arm, ${r.dropped ?? 0} dropped, stop ${r.stop ?? "unknown"}` : "no report from the line";
const c1 = (x: number) => `${x.toFixed(1)} °C`;

/** What each kind of request asks the twin for. */
function target(kind: Kind, args: Record<string, any>): { target: string; value: unknown; words: string } {
  switch (kind) {
    case "setpoint": return { target: "setpoint_c", value: args.setpoint_c, words: `hold the cold room at ${c1(args.setpoint_c)}` };
    case "compressor": return { target: "compressor", value: args.mode === "off" ? "off" : "on", words: args.mode === "off" ? "switch the compressor off" : "put the compressor back on auto" };
    case "defrost": return { target: "defrost", value: { minutes: args.minutes }, words: `defrost the cold room's coil for ${args.minutes} minutes` };
    case "fan": return { target: "fan", value: args.speed, words: `run the fan at ${args.speed} speed` };
    case "line_start": return { target: "line", value: "start", words: "start the packing line" };
    case "tote_move": return { target: "job", value: { tote: args.tote, to: args.to }, words: `move ${args.tote} to ${args.to}` };
    case "delivery_confirm": return { target: "tote", value: { tote: args.tote }, words: `record ${args.tote} as checked where the mover took it` };
  }
}

export function createGate({ site, twin, now = Date.now, keys = { publicKey: () => null } }: { site: Site; twin: TwinPort; now?: () => number; keys?: KeyBook }) {
  const policy = loadPolicy(site.orgId);
  const waiting = new Map<string, Waiting>();
  const used = new Set<string>(); // random values of approvals and resumes already used
  let seq = 0;
  let offset = "+05:00"; // the site's offset, taken from the twin's readings; a time is always shown in it

  const local = (ms: number) => {
    const m = offset === "Z" ? 0 : (offset[0] === "-" ? -1 : 1) * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6)));
    return new Date(ms + m * 60_000).toISOString().slice(0, 19) + offset;
  };
  const read = async () => {
    const s = await twin.snapshot();
    const d = s.devices?.[DEVICE];
    const tz = d?.reported?.taken_at?.match(/(Z|[+-]\d\d:\d\d)$/)?.[1];
    if (tz) offset = tz;
    return { s, d };
  };
  const roomNow = (r: Reported | null | undefined) => {
    if (!r || typeof r.temp_c !== "number") return "no reading";
    const comp = r.compressor === "off" ? "compressor off" : r.compressor === "full" ? "compressor at full" : "compressor running";
    return `${c1(r.temp_c)}, door ${r.door ?? "unknown"}, ${comp}, ${r.stop === "latched" ? "stop latched" : "no stop latched"}`;
  };

  async function record(w: Pick<Waiting, "id" | "tenant" | "kind" | "args">, revision: number, out: Record<string, unknown>) {
    await twin.record({ at: local(now()), request_id: w.id, request: { kind: w.kind, args: w.args }, by: w.tenant.person, agent: w.tenant.agent, org: w.tenant.orgId, revision, ...out });
  }

  /** Checks 1 to 5 on one reading of the twin. Returns the status, and sends the command if everything passes. */
  async function decide(w: Waiting, opts: Options, approval?: { signed: Signed; revision: number }): Promise<Status> {
    if (isLine(w.kind)) return decideLine(w, opts, approval);
    const what = target(w.kind, w.args);
    const base = { request_id: w.id, request: { kind: w.kind, args: w.args } };
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const { s, d } = await read();
      const r = d?.reported ?? null;
      const refuse = async (check: number, rule: string, value: unknown, reason: string, extra: object = {}): Promise<Status> => {
        await record(w, s.revision, { outcome: "refused", check, name: NAMES[check], rule, value, reason });
        return { ...base, status: "refused", check, name: NAMES[check], rule, value, reason, ...extra };
      };
      // 1 who
      const who = whoMayAsk(policy, site, w.tenant, w.kind);
      if (who.ok === false) return refuse(1, who.rule, `${w.tenant.agent} for ${w.tenant.person} of ${w.tenant.orgId}`, who.reason);
      // 2 the stop
      if (r?.stop === "latched") {
        const names = (d?.resume_list ?? []).map((p) => p.name);
        return refuse(2, "a latched stop refuses every actuator request; only a signed resume from someone on the resume list clears it", "latched",
          `the stop is latched${r.taken_at ? ` (reported at ${r.taken_at.slice(11, 16)})` : ""}`, { can_clear: names });
      }
      // 3 the limit, from the reference file, at the reported state now
      const limit = checkLimits(LIMITS, { target: what.target, value: what.value }, r);
      if (limit) {
        const off = what.target === "compressor" && what.value === "off" && typeof r?.temp_c === "number" && r.temp_c > LIMITS.offOnlyAtOrBelowC;
        const rule = off ? "reference file: limits.compressor_off_only_at_or_below_c" : `reference file: adjustable.${what.target}`;
        const offer = off ? { condition: `temp_c < ${LIMITS.releaseBelowC.toFixed(1)}`, text: `below ${c1(LIMITS.releaseBelowC)}` } : undefined;
        return refuse(3, rule, off ? r!.temp_c : what.value, limit, offer ? { offer } : {});
      }
      // 4 freshness
      if (opts.revision !== undefined && opts.revision !== s.revision)
        return refuse(4, "decided on the current revision", opts.revision, `decided on revision ${opts.revision}; the site is at revision ${s.revision}`);
      if (opts.expires_at && Date.parse(opts.expires_at) <= now())
        return refuse(4, "not expired", opts.expires_at, `expired at ${opts.expires_at.slice(11, 19)}`);
      if (!d?.online) return refuse(4, "the device is online", "offline", "the cold room is offline; nothing is queued");
      // 5 approval
      if (who.approval) {
        if (!approval) {
          const a: ApprovalRequest = {
            request_id: w.id, kind: w.kind, args: w.args,
            request: what.words[0].toUpperCase() + what.words.slice(1),
            why: w.reason, effect: effect(w, r), room_now: roomNow(r), revision: s.revision,
            expires_at: local(now() + who.approval.expires_after_min * 60_000), approvers: [...who.approval.from],
          };
          w.approval = a;
          waiting.set(w.id, w);
          await record(w, s.revision, { outcome: "waiting for approval", check: 5, name: "approval", rule: who.rule, value: a.approvers, reason: `asked ${a.approvers.join(" or ")} on revision ${s.revision}` });
          return { ...base, status: "waiting_for_approval", approval: a };
        }
        if (approval.revision !== s.revision)
          return refuse(5, "the approval names the revision the person saw", approval.revision,
            `approved on revision ${approval.revision}; the site is at revision ${s.revision}, so the room is not the one approved`);
      }
      // Passed: one command, decided on this revision, with an expiry. The twin checks it all again.
      const id = `${w.kind}-${w.id}`;
      const res = await twin.command({ id, device: DEVICE, target: what.target, value: what.value, decided_on_revision: s.revision,
        expires_at: local(now() + COMMAND_LIFE_MS), ...(approval ? { approval: approval.signed } : {}) });
      if (!res.accepted && /revision/i.test(res.reason ?? "")) continue; // the twin changed while we decided: start again
      if (!res.accepted) return refuse(4, "the twin's own checks", res.reason ?? "refused", `the twin refused it: ${res.reason}`);
      waiting.delete(w.id);
      await record(w, s.revision, { outcome: "passed", check: null, name: null, rule: approval ? "approved" : who.rule, value: what.value, reason: `passed as ${id}` });
      return { ...base, status: "passed", command_id: id, revision: res.revision };
    }
    return { ...base, status: "refused", check: 4, name: "freshness", rule: "decided on one revision", value: null, reason: "the site kept changing while the gate decided; ask again" };
  }

  /** Lab 44: checks 1 to 5 for the packing line and the tote mover, on one reading of the twin. */
  async function decideLine(w: Waiting, opts: Options, approval?: { signed: Signed; revision: number }): Promise<Status> {
    const base = { request_id: w.id, request: { kind: w.kind, args: w.args } };
    const a = w.args as Record<string, string>;
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const s = (await twin.snapshot()) as unknown as LineSnapshot;
      const line = s.devices?.[LINE], mover = s.devices?.[MOVER.device];
      const lr = (line?.reported ?? null) as LineReport | null;
      const mr = mover?.reported ?? null;
      const refuse = async (check: number, rule: string, value: unknown, reason: string, extra: object = {}): Promise<Status> => {
        await record(w, s.revision, { outcome: "refused", check, name: NAMES[check], rule, value, reason });
        return { ...base, status: "refused", check, name: NAMES[check], rule, value, reason, ...extra };
      };
      // 1 who
      const who = whoMayAsk(policy, site, w.tenant, w.kind);
      if (who.ok === false) return refuse(1, who.rule, `${w.tenant.agent} for ${w.tenant.person} of ${w.tenant.orgId}`, who.reason);
      // 2 the stop: the line's, and the mover's own. A person resets either on site; no request does.
      const onSite = ["a person on site, at the panel"];
      if (w.kind !== "delivery_confirm") {
        if (lr?.stop === "latched")
          return refuse(2, "a latched stop refuses every request to move; a person resets it on site", "latched",
            "the line's stop is latched, and the mover's stop input is wired to it", { can_clear: onSite });
        if (w.kind === "tote_move" && (mr?.stopped || mr?.state === "stopped"))
          return refuse(2, "a stopped mover takes no job; a person resets it at its panel", "stopped", "the tote mover is stopped", { can_clear: onSite });
      }
      // 3 the limits: the devices' reports, the reference files, and the twin's own records
      let command: { device: string; target: string; value: unknown } | null = null;
      if (w.kind === "line_start") {
        const state = lineState(lr);
        if (state === "running" || state === "checking") return refuse(3, "a start only when the line is idle or faulted", state, `the line is already ${state}`);
        const nr = notReady(lr);
        if (nr.length) return refuse(3, "every device on the line reports ready", nr.map((d) => d.device), nr.map((d) => `${d.device} is not ready: ${d.why}`).join("; "));
        command = { device: LINE, target: "line", value: "start" };
      } else if (w.kind === "tote_move") {
        const battery = mr?.battery_pct;
        if (typeof battery !== "number" || battery < MOVER.minBattery)
          return refuse(3, "reference file: limits.new_job_min_battery_pct", battery ?? null,
            `the mover's battery is ${battery ?? "unknown"} %; a new job needs at least ${MOVER.minBattery} % (machines/tote-mover/reference.yaml)`);
        const tote = s.totes?.[a.tote];
        if (!tote) return refuse(3, "a tote the twin knows", a.tote, `the twin has no tote ${a.tote}`);
        if (!MOVER.places.includes(a.to)) return refuse(3, "reference file: places", a.to, `${a.to} is not a place the mover knows`);
        if (!MOVER.places.includes(tote.at)) return refuse(3, "reference file: places", tote.at, `the twin has ${a.tote} at ${tote.at}, not at a place the mover knows`);
        if (tote.at === a.to) return refuse(3, "a job moves a tote somewhere else", a.to, `${a.tote} is already at ${a.to}`);
        const open = Object.values(s.jobs ?? {}).find((j) => j.tote === a.tote && OPEN_JOB.has(j.status));
        if (open) return refuse(3, "one job for a tote at a time", open.job_id, `${a.tote} already has job ${open.job_id}, ${open.status}`);
        let job_id = `job-${local(now()).slice(0, 10)}-${a.tote}-${tote.at}-${a.to}`;
        for (let n = 2; s.jobs?.[job_id]; n++) job_id = `job-${local(now()).slice(0, 10)}-${a.tote}-${tote.at}-${a.to}-${n}`; // never reused
        command = { device: MOVER.device, target: "job", value: { job_id, tote: a.tote, from: tote.at, to: a.to } };
      } else {
        const jobs = Object.values(s.jobs ?? {}).filter((j) => j.tote === a.tote);
        const job = [s.totes?.[a.tote]?.job, ...jobs].filter((j): j is Job => !!j).find((j) => j.status === "not_confirmed");
        if (!job) return refuse(3, "a person confirms a delivery the mover didn't report", a.tote, `${a.tote} has no delivery waiting for a person's check`);
        command = { device: YARD, target: "tote", value: { tote: a.tote, place: job.to, by: w.tenant.person } };
      }
      // 4 freshness
      if (opts.revision !== undefined && opts.revision !== s.revision)
        return refuse(4, "decided on the current revision", opts.revision, `decided on revision ${opts.revision}; the site is at revision ${s.revision}`);
      if (opts.expires_at && Date.parse(opts.expires_at) <= now()) return refuse(4, "not expired", opts.expires_at, `expired at ${opts.expires_at.slice(11, 19)}`);
      const dev = w.kind === "line_start" ? line : w.kind === "tote_move" ? mover : { online: true };
      if (!dev?.online) return refuse(4, "the device is online", "offline", `${command.device} is offline; nothing is queued`);
      // 5 approval: after a fault, a start needs a person's signed approval of the line as it is now
      const needs = who.approval && (!who.approval.only_after_fault || lineState(lr) === "faulted") ? who.approval : null;
      if (needs) {
        if (!approval) {
          const what = target(w.kind, w.args).words;
          const ap: ApprovalRequest = {
            request_id: w.id, kind: w.kind, args: w.args, request: what[0].toUpperCase() + what.slice(1), why: w.reason,
            effect: "The conveyor and the arm each check they are ready, then the line runs on from where it stopped",
            room_now: lineNow(lr), revision: s.revision, expires_at: local(now() + needs.expires_after_min * 60_000), approvers: [...needs.from],
          };
          w.approval = ap;
          waiting.set(w.id, w);
          await record(w, s.revision, { outcome: "waiting for approval", check: 5, name: "approval", rule: who.rule, value: ap.approvers, reason: `asked ${ap.approvers.join(" or ")} on revision ${s.revision}` });
          return { ...base, status: "waiting_for_approval", approval: ap };
        }
        if (approval.revision !== s.revision)
          return refuse(5, "the approval names the revision the person saw", approval.revision,
            `approved on revision ${approval.revision}; the site is at revision ${s.revision}, so the line is not the one approved`);
      }
      // Passed: one command, decided on this revision, with an expiry. The twin and the devices check again.
      const id = `${w.kind}-${w.id}`;
      const res = await twin.command({ id, ...command, decided_on_revision: s.revision, expires_at: local(now() + COMMAND_LIFE_MS), ...(approval ? { approval: approval.signed } : {}) });
      if (!res.accepted && /revision/i.test(res.reason ?? "")) continue;
      if (!res.accepted) return refuse(4, "the twin's own checks", res.reason ?? "refused", `the twin refused it: ${res.reason}`);
      waiting.delete(w.id);
      await record(w, s.revision, { outcome: "passed", check: null, name: null, rule: approval ? "approved" : who.rule, value: command.value, reason: `passed as ${id}` });
      const job = command.target === "job" ? { job_id: (command.value as { job_id: string }).job_id } : {};
      return { ...base, status: "passed", command_id: id, revision: res.revision, ...job };
    }
    return { ...base, status: "refused", check: 4, name: "freshness", rule: "decided on one revision", value: null, reason: "the site kept changing while the gate decided; ask again" };
  }

  function effect(w: Waiting, r: Reported | null | undefined) {
    const a = LIMITS.adjustable[target(w.kind, w.args).target];
    if (w.kind === "defrost" && typeof r?.temp_c === "number" && a?.warms_c)
      return `The room rises from ${c1(r.temp_c)} to about ${Math.round(r.temp_c + a.warms_c)} °C, then falls back within ${a.recovers_within_min} minutes`;
    return `The cold room is asked to ${target(w.kind, w.args).words}`;
  }

  return {
    /** read_site: the room as the twin has it now, and what is waiting. */
    async read(tenant: Tenant) {
      if (tenant.orgId !== site.orgId || tenant.siteId !== site.siteId) return { status: "refused", reason: `${tenant.orgId} may not read ${site.orgId}'s site` };
      const { s, d } = await read();
      const x = s as unknown as LineSnapshot;
      const lr = x.devices?.[LINE]?.reported ?? null;
      const lineSide = lr || x.devices?.[MOVER.device] ? {
        line: lr ? { ...lr, state: lineState(lr), line_now: lineNow(lr) } : null, mover: x.devices?.[MOVER.device]?.reported ?? null,
        order: x.order ?? null, totes: x.totes ?? {}, jobs: x.jobs ?? {}, stock: x.stock ?? [],
      } : {};
      return {
        ...lineSide,
        device: DEVICE, revision: s.revision, online: d?.online ?? false, reported: d?.reported ?? null, desired: d?.desired ?? {},
        room_now: roomNow(d?.reported), waiting: [...waiting.values()].map((w) => ({ request_id: w.id, kind: w.kind, args: w.args, for: w.condition?.text ?? "approval" })),
      };
    },

    /** plan_shift (Lab 44): the order on the twin, as blocks, cartons and totes. Plans; changes nothing. */
    async plan(tenant: Tenant) {
      if (tenant.orgId !== site.orgId || tenant.siteId !== site.siteId) return { status: "refused", reason: `${tenant.orgId} may not read ${site.orgId}'s site` };
      const s = (await twin.snapshot()) as unknown as LineSnapshot;
      if (!s.order) return { status: "refused", reason: "the twin has no order for the line" };
      return { ...planShift(s.order), revision: s.revision };
    },

    /** explain_limit: a setting's limit, and where it comes from. */
    async explain(_tenant: Tenant, setting: string) {
      const a = LIMITS.adjustable[setting];
      if (!a) return { setting, limit: "not adjustable", source: "reference file: adjustable" };
      const parts: string[] = [];
      if (a.min !== undefined && a.max !== undefined) parts.push(`${c1(a.min)} to ${c1(a.max)}${a.step ? `, in steps of ${a.step}` : ""}`);
      if (a.values) parts.push(`one of ${a.values.join(", ")}`);
      if (a.minutes) parts.push(`${a.minutes.min} to ${a.minutes.max} minutes`);
      if (setting === "compressor") parts.push(`"off" only at or below ${c1(LIMITS.offOnlyAtOrBelowC)}`);
      if (a.needs_approval) parts.push("needs a person's approval (the owner's policy)");
      return { setting, limit: parts.join("; "), source: `reference file: device/cold-room.reference.yaml, adjustable.${setting}` };
    },

    /** A request from a device tool. Returns its status, never "done". */
    async request(tenant: Tenant, kind: Kind, args: Record<string, unknown>, reason: string, opts: Options = {}): Promise<Status> {
      const w: Waiting = { id: `r${++seq}`, tenant, kind, args, reason };
      const r = await decide(w, opts);
      if (r.status === "refused" && r.offer && opts.wait) {
        // The person said yes to the offer: a waiting request, not a command. recheck() asks the gate again.
        w.condition = { below_c: LIMITS.releaseBelowC, text: r.offer.text };
        waiting.set(w.id, w);
        await record(w, (await twin.snapshot()).revision, { outcome: "waiting for a condition", check: 3, name: "limit", rule: r.rule, value: r.value, reason: `waiting until ${r.offer.text}` });
        return { request_id: w.id, request: { kind, args }, status: "waiting_for_condition", condition: r.offer.text };
      }
      return r;
    },

    /** A person's approval from their phone: signed evidence naming the request, its revision and expiry. */
    async approve(input: unknown): Promise<Status> {
      const refuse = async (rule: string, reason: string, w?: Waiting): Promise<Status> => {
        if (w) await record(w, (await twin.snapshot()).revision, { outcome: "refused", check: 5, name: "approval", rule, value: null, reason });
        return { request_id: w?.id, status: "refused", check: 5, name: "approval", rule, value: null, reason };
      };
      const s = Signed.safeParse(input);
      if (!s.success) return refuse("an approval is signed evidence", "not signed evidence: a message in the chat approves nothing");
      let id = "";
      try { id = String(JSON.parse(s.data.payload).request_id); } catch { /* checked below */ }
      const w = waiting.get(id);
      if (!w?.approval) return refuse("an approval names a waiting request", `no request ${id || "named"} is waiting for approval: it ran, expired or never was`);
      if (!w.approval.approvers.includes(s.data.by)) return refuse("the owner's policy names who approves", `${s.data.by} may not approve this; ${w.approval.approvers.join(" or ")} may`, w);
      const v = await verify(s.data, await keys.publicKey(s.data.by), ApprovalBody);
      if (v.ok === false) return refuse("an approval is signed by the person's own key", v.reason, w);
      const b = v.body;
      if (used.has(b.nonce)) return refuse("an approval is used once", "this approval was used before: a replay", w);
      used.add(b.nonce);
      if (b.kind !== w.kind || JSON.stringify(b.args) !== JSON.stringify(w.args))
        return refuse("an approval names exactly the request", `approved ${b.kind} ${JSON.stringify(b.args)}, not ${w.kind} ${JSON.stringify(w.args)}`, w);
      if (Date.parse(b.expires_at) <= now()) return refuse("an approval is unexpired", `the approval expired at ${b.expires_at.slice(11, 19)}`, w);
      return decide(w, {}, { signed: s.data, revision: b.revision });
    },

    /** A signed resume from a person's phone, after a stop. The gate checks it, then the twin, then the device. */
    async resume(input: unknown): Promise<Status> {
      const { s, d } = await read();
      const sys: Waiting = { id: `resume-${++seq}`, tenant: { ...site, agent: "a person's phone", person: String((input as any)?.by ?? "nobody") }, kind: "fan", args: {}, reason: "a signed resume" };
      const refuse = async (check: number, rule: string, reason: string): Promise<Status> => {
        await record(sys, s.revision, { outcome: "refused", check, name: NAMES[check], rule, value: "resume", reason, request: { kind: "resume", args: {} } });
        return { request_id: sys.id, status: "refused", check, name: NAMES[check], rule, value: "resume", reason };
      };
      const signed = Signed.safeParse(input);
      if (!signed.success) return refuse(1, "a resume is signed by a person's own key", "not a signed resume");
      const listed = (d?.resume_list ?? []).find((p) => p.person === signed.data.by);
      if (!listed) return refuse(1, "the device's resume list", `${signed.data.by} is not on the cold room's resume list`);
      const v = await verify(signed.data, await keys.publicKey(signed.data.by), ResumeBody);
      if (v.ok === false) return refuse(1, "a resume is signed by a person's own key", v.reason);
      const b = v.body;
      if (b.device !== DEVICE) return refuse(1, "a resume names this device", `for ${b.device}, not ${DEVICE}`);
      const issued = Date.parse(b.issued_at), expires = Date.parse(b.expires_at);
      if (expires <= issued || expires - issued > RESUME_MAX_LIFE_MS) return refuse(4, "a resume lives at most 2 minutes", `it runs ${b.issued_at.slice(11, 19)} to ${b.expires_at.slice(11, 19)}`);
      if (expires <= now()) return refuse(4, "not expired", `expired at ${b.expires_at.slice(11, 19)}`);
      if (issued > now() + PHONE_SKEW_MS) return refuse(4, "not from the future", `signed at ${b.issued_at.slice(11, 19)}`);
      if (used.has(b.nonce)) return refuse(4, "a resume is used once", "this resume was used before: a replay");
      used.add(b.nonce);
      if (d?.reported?.stop !== "latched") return refuse(2, "a resume clears a latched stop", "nothing to clear: the stop is not latched");
      const res = await twin.resume(signed.data);
      if (!res.accepted) return refuse(4, "the twin's own checks", `the twin refused it: ${res.reason}`);
      await record(sys, s.revision, { outcome: "passed", check: null, name: null, rule: `signed by ${listed.name}, on the resume list`, value: "resume", reason: "passed to the twin; the device checks it again", request: { kind: "resume", args: {} } });
      return { request_id: sys.id, status: "passed", command_id: sys.id, revision: s.revision };
    },

    /**
     * Ask the gate again about what is waiting, on the twin as it is now. A waiting request whose condition is met
     * goes through every check again; an approval request whose revision is no longer current is asked again, with
     * the new picture, and the old one approves nothing. The worker calls this whenever the twin changes.
     */
    async recheck(): Promise<{ asked: ApprovalRequest[]; passed: Status[] }> {
      const asked: ApprovalRequest[] = [], passed: Status[] = [];
      for (const w of [...waiting.values()]) {
        const { s, d } = await read();
        if (w.condition) {
          const t = d?.reported?.temp_c;
          if (typeof t === "number" && t < w.condition.below_c) {
            const r = await decide({ ...w }, {});
            if (r.status === "passed") { waiting.delete(w.id); passed.push(r); }
          }
        } else if (w.approval) {
          if (Date.parse(w.approval.expires_at) <= now()) { waiting.delete(w.id); await record(w, s.revision, { outcome: "expired", check: 5, name: "approval", rule: "an approval request expires", value: w.approval.expires_at, reason: "no approval in time" }); continue; }
          if (w.approval.revision !== s.revision) {
            const r = await decide(w, {}); // asks again on the current revision (or refuses, if the room now can't)
            if (r.status === "waiting_for_approval") asked.push(r.approval);
            else waiting.delete(w.id);
          }
        }
      }
      return { asked, passed };
    },
  };
}

export type Gate = ReturnType<typeof createGate>;
