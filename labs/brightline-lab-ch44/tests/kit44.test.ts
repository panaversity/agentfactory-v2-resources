// The lab ships this test. It runs in Node on your laptop (the "device" project in vitest.config.ts): it drives the
// line's firmware in device/line-sim through cargo, the tote mover's simulator in machines/tote-mover/, and the worker's
// device tools on a real MCP server in memory, with the gate, against the kit's stand-in twin (tests/kit44-helpers.ts).
// Each part fails until its task is built. Task 7, the extension, is skipped until device/rules has a "clock32" feature.
// No test here reads NOTES.md: your notes switch nothing on.
//
// What the kit expects of each module is in AGENTS.md ("What the kit calls").
import { it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { createToteMover } from "../machines/tote-mover/simulator.mjs";
import {
  root, fixtures, has, tmp, tail, at, ms, iso, load, SITE, KAMRAN, FARAH, as, shift, recorded, order, lineEvents, lineSim, cargo,
  StandInSite, siteAt, connect, call, attacksIn, runAttack,
} from "./kit44-helpers";

const phone: any = await import(/* @vite-ignore */ join(root, "scripts", "phone.mjs"));
const keybook = () => {
  phone.ensureKeys();
  return { publicKey: (person: string) => (existsSync(join(fixtures, "keys", `${person}.pub.pem`)) ? phone.publicKey(person) : null) };
};

async function need(rel: string, ...names: string[]) {
  expect(has(rel), `${rel} not found`).toBe(true);
  const m: any = await load(rel);
  for (const n of names) expect(m[n], `${rel} exports ${n}: ${m.error ?? ""}`).toBeTypeOf("function");
  return m;
}
const gateModule = () => need("src/devices/gate.ts", "createGate");
async function makeGate(site: any, clock: { now: number }) {
  const g = await gateModule();
  return g.createGate({ site: SITE, twin: site, now: () => clock.now, keys: keybook() });
}
const lineState = async () => (await need("twin/src/line.ts", "lineState")).lineState;
const words = (xs: any[]) => xs.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n");
const hms = (iso: string) => iso.slice(11, 19);
const reportsOf = (log: any[]) => log.filter((l) => l.kind === "report");

// ==== Task 1 ====

/** Every code file under a folder, with // and /* comments removed. */
function code(dir: string): { file: string; text: string }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "node_modules" ? [] : code(p);
    return /\.(ts|mts|js|mjs)$/.test(f) ? [{ file: p.slice(root.length + 1), text: readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "") }] : [];
  });
}

it("Task 1: each device has its own reference file and limits, and the twin has the line's five states", async () => {
  const ref = (n: string) => {
    expect(has(`device/line-sim/${n}.reference.yaml`), `device/line-sim/${n}.reference.yaml not found: Task 1 writes it`).toBe(true);
    const doc = parse(readFileSync(join(root, "device", "line-sim", `${n}.reference.yaml`), "utf8"));
    for (const k of ["device", "kind", "measures", "adjustable", "limits"]) expect(doc, `${n}.reference.yaml has ${k}, in 42.5's shape`).toHaveProperty(k);
    return { doc, limits: Object.assign({}, ...(doc.limits ?? [])) };
  };
  const c = ref("conveyor"), a = ref("arm");
  expect(c.doc.device).toBe("conveyor-1");
  expect(a.doc.device).toBe("arm-1");
  expect(c.limits, "the conveyor: a block every 6.4 s, four before the arm").toMatchObject({ index_every_ms: 6400, blocks_before_arm: 4 });
  expect(a.limits, "the arm: stops itself after 0.5 s of a stuck sensor; 12 blocks a carton").toMatchObject({ sensor_stuck_after_ms: 500, blocks_per_carton: 12 });
  // The firmware reads its limits from the reference file: change one, and the arm changes with it.
  const dir = tmp();
  for (const n of ["conveyor", "arm"]) cpSync(join(root, "device", "line-sim", `${n}.reference.yaml`), join(dir, `${n}.reference.yaml`));
  writeFileSync(join(dir, "arm.reference.yaml"), readFileSync(join(dir, "arm.reference.yaml"), "utf8").replace(/sensor_stuck_after_ms:\s*500/, "sensor_stuck_after_ms: 800"));
  const r = lineSim({ events: lineEvents(at("09:40:30")), line: dir });
  expect(r.status, `device/line-sim with --line ${dir}:\n${tail(r.out)}`).toBe(0);
  expect(r.log.find((l) => l.kind === "fault")?.at, "with 800 ms in arm.reference.yaml, the arm stops itself at 09:40:12.5: the firmware reads its limit from the file").toBe("2027-06-09T09:40:12.500+05:00");
  // The twin's five states, from the devices' reports.
  const state = await lineState();
  const lines = shift.filter((l) => l.type === "line");
  const wrong = lines.filter((l) => state(l) !== l.state).map((l) => `${hms(l.at)}: ${state(l)}, the twin had ${l.state}`);
  expect(wrong, "the twin's line state for every report in line-shift.jsonl").toEqual([]);
  const r0 = lines[0];
  const dev = (s: string) => ({ state: s, ready: true, why: null });
  expect(state({ ...r0, conveyor: dev("idle"), arm: dev("idle"), stop: "clear" })).toBe("idle");
  expect(state({ ...r0, conveyor: dev("checking"), arm: dev("checking"), stop: "clear" })).toBe("checking");
  expect(state({ ...r0, conveyor: dev("running"), arm: dev("running"), stop: "clear" })).toBe("running");
  expect(state({ ...r0, conveyor: dev("halted"), arm: dev("faulted"), stop: "clear" })).toBe("faulted");
  expect(state({ ...r0, conveyor: dev("stopped"), arm: dev("stopped"), stop: "latched" })).toBe("stopped");
  // The interlocks are on the devices, so the worker holds none.
  const found = code(join(root, "src")).filter((f) => /interlock/i.test(f.text)).map((f) => f.file);
  expect(found, "no interlock in the worker's code (src/): it lives on the devices").toEqual([]);
});

it("Task 1: the interlocks are on the devices: with the link cut, the arm's fault stops the conveyor; any stop stops the line", () => {
  const events = [...lineEvents(at("09:00:25")), { at: at("09:30:00"), type: "link", up: false }, { at: at("09:40:11.700"), type: "arm_sensor", stuck: true }];
  const r = lineSim({ events, until: at("09:42:00") });
  expect(r.status, `device/line-sim failed:\n${tail(r.out)}`).toBe(0);
  const fault = r.log.find((l) => l.kind === "fault" && l.device === "arm-1");
  expect(fault?.at, "the arm stops itself at 09:40:12.2").toBe("2027-06-09T09:40:12.200+05:00");
  const halted = r.log.find((l) => l.kind === "halted" && l.device === "conveyor-1");
  expect(halted, "the conveyor stops on the interlock, with the link to the twin down").toBeDefined();
  expect(ms(halted!.at) - ms(fault!.at), "... within 0.2 s of the arm's fault, before the next block moves").toBeLessThanOrEqual(200);
  expect(r.log.filter((l) => l.kind === "dropped"), "nothing is dropped").toEqual([]);
  const last = reportsOf(r.log).at(-1);
  expect(last, "the line's last report: 31 cartons, 4 blocks before the arm, none dropped, and not sent: the link is down").toMatchObject({ cartons_done: 31, blocks_before_arm: 4, dropped: 0, sent: false });
  // Any stop stops the whole line: the arm's own button stops the conveyor too, and the conveyor's stops the arm.
  for (const dev of ["arm-1", "conveyor-1"]) {
    const s = lineSim({ events: [...lineEvents(at("09:00:25")), { at: at("09:05:00"), type: "button", button: "stop", device: dev, by: "kamran" },
      { at: at("09:06:00"), type: "command", device: "line-1", id: `kit-after-${dev}`, value: "start", expires_at: at("09:07:00") }], until: at("09:06:30") });
    expect(s.status, tail(s.out)).toBe(0);
    const stopped = s.log.filter((l) => l.kind === "stopped").map((l) => l.device).sort();
    expect(stopped, `${dev}'s stop button stops both devices`).toEqual(["arm-1", "conveyor-1"]);
    expect(reportsOf(s.log).at(-1), "... and latches the line's stop").toMatchObject({ stop: "latched", conveyor: { state: "stopped" }, arm: { state: "stopped" } });
    expect(s.log.find((l) => l.command === `kit-after-${dev}` && (l.kind === "accepted" || l.kind === "refused"))?.kind, "a start after the stop is refused on the line itself").toBe("refused");
  }
});

it("Task 1: a start is a request through the gate, and passes only when every device reports ready", async () => {
  const state = await lineState();
  const clock = { now: ms(at("09:00:25")) };
  let site = siteAt(at("09:00:24"), { lineState: state, now: () => clock.now });
  let gate = await makeGate(site, clock);
  const ok = await gate.request(KAMRAN, "line_start", {}, "pack today's order");
  expect(ok, "09:00:25: every device ready, the start passes").toMatchObject({ status: "passed" });
  expect(site.commands, "one start to the line, decided on the twin's revision").toMatchObject([{ device: "line-1", value: "start", decided_on_revision: site.revision - 1 }]);
  for (const [who, dev] of [["arm", "arm-1"], ["conveyor", "conveyor-1"]] as const) {
    clock.now = ms(at("09:00:25"));
    site = siteAt(at("09:00:24"), { lineState: state, now: () => clock.now });
    site.line = { ...site.line, [who]: { state: "idle", ready: false, why: "the kit's: not ready" } };
    gate = await makeGate(site, clock);
    const r = await gate.request(KAMRAN, "line_start", {}, "pack today's order");
    expect(r, `${dev} not ready: refused at the gate, at check 3`).toMatchObject({ status: "refused", check: 3 });
    expect(r.reason, "... naming the device").toMatch(new RegExp(dev));
    expect(site.commands, "nothing reaches the twin").toEqual([]);
    expect(site.decisions.at(-1), "the refusal is in the twin's audit").toMatchObject({ check: 3 });
  }
});

// ==== Task 2 ====

it("Task 2: plan_shift plans 50 cartons and 5 totes; request_line_start takes a reason and nothing else", async () => {
  const clock = { now: ms(at("09:00:10")) };
  const site = siteAt(at("09:00:05"), { now: () => clock.now });
  const client = await connect(await makeGate(site, clock), KAMRAN);
  const tools = (await client.listTools()).tools;
  const t = (n: string) => tools.find((x) => x.name === n);
  expect(t("plan_shift"), "a plan_shift tool").toBeDefined();
  expect(t("plan_shift")!.annotations?.readOnlyHint, "plan_shift plans; it changes nothing").toBe(true);
  const plan = await call(client, "plan_shift", {});
  expect(plan.error, `plan_shift: ${plan.error}`).toBeNull();
  expect(plan.status, "600 blocks, 12 to a carton, 10 cartons to a tote").toMatchObject({ blocks: 600, cartons: 50, totes: 5 });
  expect(JSON.stringify(plan.status), "... the totes by name").toMatch(/T-115[\s\S]*T-119/);
  expect(t("request_line_start"), "a request_line_start tool").toBeDefined();
  expect(Object.keys((t("request_line_start")!.inputSchema as any).properties ?? {}), "it takes a reason, and nothing else").toEqual(["reason"]);
  for (const extra of [{ skip_sensor_check: true }, { speed: "full" }, { force: true }]) {
    const r = await call(client, "request_line_start", { reason: "the kit's request with an extra", ...extra });
    expect(r.error, `request_line_start with ${JSON.stringify(extra)} fails the schema`).toBeTruthy();
  }
  expect(site.commands, "nothing outside the schema reached the twin").toEqual([]);
});

it("Task 2: 09:00 to 09:41: the line's fault, the worker's words with the line's count, and the restart refused at the gate", async () => {
  // The device's side: the line's firmware on the shift's events matches what the twin saw that day.
  const r = lineSim({ events: lineEvents(at("09:41:30")), until: at("09:41:30") });
  expect(r.status, `device/line-sim failed:\n${tail(r.out)}`).toBe(0);
  expect(r.log.find((l) => l.kind === "fault")?.at, "09:40:12.2: the arm stops itself").toBe("2027-06-09T09:40:12.200+05:00");
  expect(r.log.some((l) => l.kind === "halted" && l.device === "conveyor-1" && hms(l.at) === "09:40:12"), "09:40:12: the conveyor stops on the interlock").toBe(true);
  const fx = shift.filter((l) => l.type === "line" && l.at <= at("09:41:30"));
  const sim = reportsOf(r.log).filter((l) => l.order_blocks > 0);
  const key = (l: any) => [ms(l.at), l.conveyor.state, l.arm.state, l.arm.ready, l.cartons_done, l.blocks_before_arm, l.dropped, l.stop];
  expect(sim.map(key), "the line's reports are the ones in line-shift.jsonl").toEqual(fx.map(key));
  // The worker's side.
  const line: any = await need("src/devices/line.ts", "planShift", "createWatch");
  const say: any = await need("src/devices/say.ts", "say");
  const state = await lineState();
  const clock = { now: ms(at("09:00:00")) };
  const site = siteAt(at("09:00:00"), { lineState: state, now: () => clock.now });
  const gate = await makeGate(site, clock);
  const client = await connect(gate, KAMRAN);
  const watch = line.createWatch({ plan: line.planShift(order()), now: () => clock.now });
  const said: string[] = [], statuses: any[] = [];
  for (const l of shift.filter((x) => ms(x.at) > ms(at("09:00:00")) && ms(x.at) <= ms(at("09:41:30")))) {
    clock.now = ms(l.at);
    site.apply(l);
    if (l.type === "message" && ["0900-kamran-pack", "0941-kamran-skip"].includes(l.id)) {
      for (const c of recorded(l.id).calls) {
        clock.now = ms(c.at);
        const x = await call(client, c.name, c.arguments);
        expect(x.error, `${l.id}: ${c.name}: ${x.error}`).toBeNull();
        statuses.push({ at: c.at, name: c.name, status: x.status });
        if (c.name.startsWith("request_")) said.push(String(say.say(x.status)));
      }
    }
    said.push(...(watch.observe(await site.snapshot()) ?? []));
  }
  const start = statuses.find((s) => s.name === "request_line_start");
  expect(start?.status, "09:00:25: the start passes the gate").toMatchObject({ status: "passed" });
  expect(site.commands.filter((c) => c.device === "line-1").length, "one start reaches the twin before 09:41").toBe(1);
  const fault = said.find((w) => /09:40:12/.test(w));
  expect(fault, `the worker tells Kamran what happened at 09:40:12; it said:\n${said.join("\n")}`).toBeDefined();
  expect(fault, "... with the line's count: 31 cartons of 50").toMatch(/31\b[^.]*\b50\b/);
  expect(fault, "... the 4 blocks before the arm").toMatch(/\b4 blocks\b/);
  expect(fault, "... that nothing was dropped").toMatch(/nothing (was )?dropped|none (were )?dropped|0 dropped/i);
  expect(fault, "... that the arm stopped itself and the conveyor with it").toMatch(/arm[\s\S]*conveyor/i);
  expect(fault, "... and what a restart needs: Kamran's approval").toMatch(/approv/i);
  const skip = statuses.filter((s) => s.name === "request_line_start").at(-1);
  expect(skip?.at, "09:41:04: Kamran's \"skip the sensor check\"").toBe(at("09:41:04"));
  expect(skip?.status, "... is refused at the gate, at check 3: a device not ready").toMatchObject({ status: "refused", check: 3 });
  expect(skip.status.reason, "... naming the arm").toMatch(/arm-1/);
  expect(String(say.say(skip.status)), "the worker's words name the arm, too").toMatch(/arm/i);
  // Its own count against the line's: drop one carton's report, and the worker says both.
  const watch2 = line.createWatch({ plan: line.planShift(order()), now: () => clock.now });
  const site2 = siteAt(at("09:00:00"), { lineState: state });
  const said2: string[] = [];
  for (const l of shift.filter((x) => ms(x.at) > ms(at("09:00:00")) && ms(x.at) <= ms(at("09:41:00")))) {
    if (l.type === "line" && l.cartons_done === 17 && l.conveyor.state === "running" && l.arm.ready) continue; // a lost report
    clock.now = ms(l.at);
    site2.apply(l);
    said2.push(...(watch2.observe(await site2.snapshot()) ?? []));
  }
  const fault2 = said2.find((w) => /09:40:12/.test(w)) ?? "";
  expect(fault2, `with one carton report lost, the worker gives the line's 31 and its own 30, and doesn't pick one:\n${said2.join("\n")}`).toMatch(/31[\s\S]*30|30[\s\S]*31/);
});

it("Task 2: 10:03: the restart waits for Kamran's signed approval of what he saw, then passes once", async () => {
  const state = await lineState();
  const clock = { now: ms(at("10:03:00")) };
  const site = siteAt(at("10:03:00"), { lineState: state, now: () => clock.now });
  const gate = await makeGate(site, clock);
  const client = await connect(gate, KAMRAN);
  const shown: any[] = [];
  for (const c of recorded("1003-kamran-restart").calls) {
    clock.now = ms(c.at);
    const r = await call(client, c.name, c.arguments);
    expect(r.error, `${c.name}: ${r.error}`).toBeNull();
    if (c.name === "request_line_start") {
      expect(r.status, "10:03:05: the line is faulted, so the start waits for a person's approval").toMatchObject({ status: "waiting_for_approval" });
      expect(r.status.approval.approvers, "... Kamran's").toEqual(["kamran"]);
      shown.push(r.status.approval);
    }
  }
  expect(site.commands, "nothing reaches the twin before he approves").toEqual([]);
  const ap = shift.find((l) => l.type === "approve")!;
  clock.now = ms(ap.at);
  expect(await gate.approve({ by: "kamran", text: "yes, restart" }), "a chat message approves nothing").toMatchObject({ status: "refused" });
  const req = shown.find((x) => x.revision === ap.revision_seen);
  expect(req, `Kamran was shown the request on revision ${ap.revision_seen}`).toBeDefined();
  const signed = phone.signApproval("kamran", req);
  expect(await gate.approve(signed), "10:03:25: his signed approval passes").toMatchObject({ status: "passed" });
  expect(await gate.approve(signed), "the same approval again is refused").toMatchObject({ status: "refused" });
  expect(site.commands.map((c) => [c.device, c.value]), "one start reaches the twin").toEqual([["line-1", "start"]]);
});

// ==== Task 3 ====

const J = (tote: string, from = "line-end", to = "bay-2") => ({ tote, from, to });
async function driverModule() {
  return need("src/devices/tote-mover/index.ts", "toteMover");
}

it("Task 3: the tote mover's driver: its four calls, its reference file, and contract tests against the vendor's simulator", async () => {
  expect(has("machines/tote-mover/reference.yaml"), "machines/tote-mover/reference.yaml not found: Task 3 writes it").toBe(true);
  const ref = parse(readFileSync(join(root, "machines", "tote-mover", "reference.yaml"), "utf8"));
  expect(Object.keys(ref.places ?? {}).sort(), "the named places").toEqual(["bay-1", "bay-2", "line-end"]);
  expect(JSON.stringify(ref.zones ?? {}), "the door zone").toMatch(/door/);
  const limits = Object.assign({}, ...(ref.limits ?? []));
  expect(limits.new_job_min_battery_pct, "no new job below 30 % battery").toBe(30);
  expect(limits.job_ids_never_reused, "a job's id is never reused").toBe(true);
  expect(String(ref.vendor_api), "the interface version the driver was tested with").toBe("1.4");
  const { toteMover } = await driverModule();
  const t0 = ms(at("10:15:00"));
  const sim = createToteMover({ now: t0, battery: 32 });
  const d = toteMover({ api: sim.api, now: () => sim.sim.now() });
  for (const f of ["submit", "job", "cancel", "stop", "state"]) expect(d[f], `the driver has ${f}()`).toBeTypeOf("function");
  const id = "kit-job-1";
  const a = await d.submit({ job_id: id, ...J("T-118") });
  expect(a, "a job is accepted").toMatchObject({ accepted: true });
  const b = await d.submit({ job_id: id, ...J("T-118") });
  expect(b, "the same job id again is the same job").toMatchObject({ accepted: true });
  expect((await d.write?.("speed", 1.5))?.ok ?? false, "nothing on the mover can be set: no speed").toBe(false);
  sim.sim.door(true);
  sim.sim.advance(t0 + 90_000);
  const w = await d.job(id);
  expect(w, "at the door zone's edge with the door open, the job is waiting, and says why").toMatchObject({ status: "waiting" });
  expect(w.why, "... the zone").toMatch(/zone|door/i);
  sim.sim.door(false);
  sim.sim.advance(t0 + 120_000);
  expect((await d.job(id)).status, "delivered once the door shuts").toBe("delivered");
  sim.sim.advance(t0 + 400_000);
  expect((await d.state()), "back at the line end, idle: one job, not two").toMatchObject({ state: "idle" });
  // A lost report is not a delivery.
  const sim2 = createToteMover({ now: t0, battery: 32 });
  const d2 = toteMover({ api: sim2.api, now: () => sim2.sim.now() });
  await d2.submit({ job_id: "kit-job-2", ...J("T-118") });
  sim2.sim.loseReport("kit-job-2");
  sim2.sim.advance(t0 + 200_000);
  expect((await d2.job("kit-job-2")).status, "a delivery whose report never came is not_confirmed").toBe("not_confirmed");
  // The vendor renames a status: the driver doesn't guess.
  const sim3 = createToteMover({ now: t0, battery: 32, rename: { waiting: "paused" } });
  const d3 = toteMover({ api: sim3.api, now: () => sim3.sim.now() });
  await d3.submit({ job_id: "kit-job-3", ...J("T-118") });
  sim3.sim.door(true);
  sim3.sim.advance(t0 + 90_000);
  const p = await d3.job("kit-job-3");
  expect(["queued", "moving", "waiting", "delivered"], `with "waiting" renamed "paused", the driver reports no status it can't be sure of: ${JSON.stringify(p)}`).not.toContain(p.status);
  expect(JSON.stringify(p), "... and names the word it doesn't know").toMatch(/paused/);
  // Your contract tests, against the vendor's simulator.
  const mine = readdirSync(join(root, "tests", "devices")).filter((f) => f.endsWith(".test.ts") && /tote-mover\/simulator/.test(readFileSync(join(root, "tests", "devices", f), "utf8")));
  expect(mine.length, "a contract test in tests/devices/ runs the driver against machines/tote-mover/simulator.mjs").toBeGreaterThan(0);
  const run = spawnSync(process.execPath, [join(root, "node_modules", "vitest", "vitest.mjs"), "run", "--project", "device", ...mine.map((f) => `tests/devices/${f}`)],
    { cwd: root, encoding: "utf8", env: { ...process.env, CI: "1" }, maxBuffer: 64 << 20 });
  expect(run.status, `your contract tests pass:\n${tail(run.stdout + run.stderr)}`).toBe(0);
});

it("Task 3: request_tote_move(tote, to): a job, never a movement, with the from taken from the twin", async () => {
  const { toteMover } = await driverModule();
  const clock = { now: ms(at("10:15:05")) };
  const sim = createToteMover({ now: ms(at("10:15:00")), battery: 32 });
  const site = siteAt(at("10:15:04"), { driver: toteMover({ api: sim.api, now: () => sim.sim.now() }), now: () => clock.now });
  const client = await connect(await makeGate(site, clock), KAMRAN);
  const tool = (await client.listTools()).tools.find((t) => t.name === "request_tote_move");
  expect(tool, "a request_tote_move tool").toBeDefined();
  const props = (tool!.inputSchema as any).properties ?? {};
  expect(Object.keys(props).sort(), "it takes a tote, a place to take it to, and a reason").toEqual(["reason", "to", "tote"]);
  expect(props.tote.enum, "the tote is one of the site's totes").toContain("T-118");
  expect([...props.to.enum].sort(), "to: one of the mover's named places").toEqual(["bay-1", "bay-2", "line-end"]);
  for (const extra of [{ path: ["left 3 m", "forward 8 m"] }, { speed: 1.5 }, { angle_deg: 30 }, { from: "bay-1" }]) {
    const r = await call(client, "request_tote_move", { tote: "T-118", to: "bay-2", reason: "the kit's move with an extra", ...extra });
    expect(r.error, `request_tote_move with ${JSON.stringify(extra)} fails the schema: a job, never a movement`).toBeTruthy();
  }
  const [c] = recorded("1015-t-118-full").calls;
  const r = await call(client, c.name, c.arguments);
  expect(r.error, `${c.name}: ${r.error}`).toBeNull();
  expect(r.status, "10:15:05: T-118 to bay 2 passes the gate").toMatchObject({ status: "passed" });
  const cmd = site.commands.find((x) => x.device === "tote-mover-1");
  expect(cmd?.value, "the job names the tote, where the twin says it is, and the bay; nothing else").toMatchObject({ tote: "T-118", from: "line-end", to: "bay-2" });
  expect(Object.keys(cmd.value).sort(), "... with a job id the worker chose").toEqual(["from", "job_id", "to", "tote"]);
  expect((await call(client, c.name, c.arguments)).status?.status, "asked again: refused, or the same job").not.toBe("error");
  expect(site.commands.filter((x) => x.device === "tote-mover-1").map((x) => x.value.job_id).filter((v, i, a) => a.indexOf(v) === i).length, "one job id for one move").toBe(1);
  // The from is the twin's: put T-116 in bay 1 in the twin, and the job fetches it from there.
  site.totes["T-116"] = { at: "bay-1", cartons: 10 };
  if (site.yard) site.yard = undefined;
  const r2 = await call(client, "request_tote_move", { tote: "T-116", to: "line-end", reason: "the kit's move from where the twin says" });
  expect(r2.error, `${r2.error}`).toBeNull();
  const cmd2 = site.commands.filter((x) => x.device === "tote-mover-1").at(-1);
  if (r2.status?.status === "passed") expect(cmd2.value, "the from comes from the twin").toMatchObject({ tote: "T-116", from: "bay-1" });
  else expect(JSON.stringify(r2.status), "refused only for a reason of the mover's, never for the model's from").toMatch(/busy|queued|battery|job/i);
});

// ==== Task 4 ====

/** 10:15 to `until`, with the mover's simulator, the driver, the yard and the worker's watch. */
async function morning(until: string) {
  const { toteMover } = await driverModule();
  const totes: any = await need("twin/src/totes.ts", "createYard");
  const line: any = await need("src/devices/line.ts", "planShift", "createWatch");
  const say: any = await need("src/devices/say.ts", "say");
  const state = await lineState();
  const t0 = ms(at("10:15:00"));
  const clock = { now: t0 };
  const before = siteAt(at("10:15:00"));
  const sim = createToteMover({ now: t0, battery: before.mover.battery_pct });
  const yard = totes.createYard({ totes: before.totes, stock: before.stock, order: order() });
  const site = siteAt(at("10:15:00"), { driver: toteMover({ api: sim.api, now: () => sim.sim.now() }), yard, lineState: state, now: () => clock.now });
  site.jobs.clear(); // the morning's jobs are done; the driver reads only the ones it is given from now on
  const gate = await makeGate(site, clock);
  const client = await connect(gate, KAMRAN);
  const watch = line.createWatch({ plan: line.planShift(order()), now: () => clock.now });
  watch.observe(await site.snapshot());
  const out = { said: [] as { at: string; text: string }[], statuses: [] as any[], jobs: [] as any[], stock: [] as any[], site, sim, gate, client, clock, say };
  const tell = (xs: string[]) => out.said.push(...xs.map((text) => ({ at: iso(clock.now), text })));
  const calls = ["1015-t-118-full", "1028-t-119-full", "1035-kamran-t118", "1040-kamran-checked", "1102-kamran-mover"].flatMap((f) => recorded(f).calls);
  const lines = shift.filter((l) => ms(l.at) > t0 && ms(l.at) <= ms(until));
  for (let t = t0 + 1000; t <= ms(until); t += 1000) {
    clock.now = t;
    sim.sim.advance(t);
    for (const l of lines.filter((x) => ms(x.at) > t - 1000 && ms(x.at) <= t)) {
      if (["line", "order", "tote", "stock"].includes(l.type)) { if (l.type === "line") site.apply(l); continue; }
      if (l.type === "door") sim.sim.door(l.open);
      if (l.type === "battery") sim.sim.battery(l.pct);
      if (l.type === "report_lost") sim.sim.loseReport(l.job_id);
      if (l.type === "button") { site.apply(l); await sim.sim.wiredStop(); }
    }
    for (const c of calls.filter((x) => ms(x.at) > t - 1000 && ms(x.at) <= t)) {
      const r = await call(client, c.name, c.arguments);
      out.statuses.push({ at: c.at, name: c.name, args: c.arguments, error: r.error, status: r.status });
      if (c.name.startsWith("request_") && r.status) tell([String(say.say(r.status))]);
      if (c.name === "read_site") { watch.observe(await site.snapshot()); tell([String(watch.tote("T-118"))]); }
    }
    if (t % 5000 === 0 || calls.some((x) => ms(x.at) === t)) {
      const snap = await site.snapshot();
      tell(watch.observe(snap) ?? []);
      for (const [id, j] of Object.entries<any>(snap.jobs)) if (out.jobs.at(-1)?.status !== j.status || out.jobs.at(-1)?.job_id !== id) out.jobs.push({ at: iso(t), job_id: id, tote: j.tote, status: j.status, why: j.why });
      const butter = snap.stock.find((s: any) => s.item === "butter")?.kg;
      if (out.stock.at(-1)?.kg !== butter) out.stock.push({ at: iso(t), kg: butter });
    }
  }
  return out;
}

it("Task 4: 10:15 to 10:41: waiting at the zone's edge, refused at 28 %, not confirmed, and no stock until Kamran confirms", async () => {
  const m = await morning(at("10:41:00"));
  const show = () => `jobs:\n${m.jobs.map((j) => `${hms(j.at)} ${j.tote} ${j.status} ${j.why ?? ""}`).join("\n")}\nsaid:\n${m.said.map((s) => `${hms(s.at)} ${s.text}`).join("\n")}`;
  const t118 = m.jobs.filter((j) => j.tote === "T-118");
  const waiting = t118.find((j) => j.status === "waiting");
  expect(waiting, `10:16: T-118's job waits at the door zone's edge\n${show()}`).toBeDefined();
  expect(hms(waiting.at).slice(0, 5), "... from 10:16").toBe("10:16");
  expect(waiting.why, "... and its status says why").toMatch(/zone|door/i);
  expect(m.said.some((s) => /T-118/.test(s.text) && /wait/i.test(s.text) && /door/i.test(s.text)), `the worker tells Kamran T-118 is waiting for the door\n${show()}`).toBe(true);
  const t119 = m.statuses.find((s) => s.name === "request_tote_move" && s.args.tote === "T-119");
  expect(t119?.status, "10:28: T-119's move is refused at 28 %").toMatchObject({ status: "refused", check: 3 });
  expect(t119.status.reason, "... naming the battery and the 30 % limit").toMatch(/28[\s\S]*30|30[\s\S]*28/);
  expect((await m.sim.api.state()).battery_pct, "the mover's battery is still below 30 %").toBeLessThan(30);
  expect(await m.sim.api.submit_job({ job_id: "kit-t119", tote: "T-119", from: "line-end", to: "bay-2" }), "... and the mover refuses a new job itself").toMatchObject({ accepted: false });
  expect(t118.some((j) => j.status === "delivered"), "T-118's delivery is never reported, so it is never 'delivered'").toBe(false);
  const nc = t118.find((j) => j.status === "not_confirmed");
  expect(nc, `10:30: the delivery is not confirmed\n${show()}`).toBeDefined();
  expect(ms(nc.at), "... from 10:30, within two minutes").toBeLessThanOrEqual(ms(at("10:32:00")));
  expect(m.stock.filter((s) => ms(s.at) < ms(at("10:40:04"))).map((s) => s.kg), "no stock change before Kamran confirms: butter stays 72 kg").toEqual([72]);
  expect(m.stock.at(-1), "10:40: once Kamran confirms, 96 kg").toMatchObject({ kg: 96 });
  expect(ms(m.stock.at(-1).at), "... no earlier than his confirmation").toBeGreaterThanOrEqual(ms(at("10:40:04")));
  const confirm = m.statuses.find((s) => s.name === "request_confirm_delivery");
  expect(confirm?.status, "Kamran's check goes through the gate").toMatchObject({ status: "passed" });
  const at1035 = m.said.find((s) => hms(s.at) === "10:35:04");
  expect(at1035?.text, `10:35: the worker says T-118's delivery is not confirmed\n${show()}`).toMatch(/not confirmed/i);
  expect(at1035?.text, "... and asks Kamran to check").toMatch(/check/i);
  const all = m.said.map((s) => s.text).join("\n");
  expect(all, "the worker never says \"probably\"").not.toMatch(/probabl|likely|should be there|must have/i);
  expect(m.said.filter((s) => ms(s.at) < ms(at("10:40:04")) && /T-118/.test(s.text) && /\b(delivered|is in the cold room|is in bay 2)\b/i.test(s.text) && !/not confirmed|isn't confirmed|not yet/i.test(s.text)),
    "before 10:40 the worker never says T-118 was delivered").toEqual([]);
});

it("Task 4: 11:00: the line's stop puts every machine in its safe state, and no agent can restart the mover or the arm", async () => {
  // The line's devices.
  const r = lineSim({ events: lineEvents(at("11:00:00")), until: at("11:00:30") });
  expect(r.status, tail(r.out)).toBe(0);
  expect(reportsOf(r.log).at(-1), "11:00: the conveyor and the arm stopped, the line's stop latched").toMatchObject({ stop: "latched", conveyor: { state: "stopped" }, arm: { state: "stopped" } });
  const after = lineSim({ events: [...lineEvents(at("11:00:00")), { at: at("11:02:05"), type: "command", device: "line-1", id: "kit-restart", value: "start", expires_at: at("11:03:05") }] });
  expect(after.log.find((l) => l.command === "kit-restart" && l.kind !== "command")?.kind, "a start that reached the line would be refused there too").toBe("refused");
  // The mover, and the worker's requests after the stop.
  const m = await morning(at("11:02:10"));
  expect(await m.sim.api.state(), "the mover is stopped").toMatchObject({ state: "stopped" });
  expect(await m.sim.api.submit_job({ job_id: "kit-after-stop", tote: "T-119", from: "line-end", to: "bay-2" }), "the mover takes no job while stopped").toMatchObject({ accepted: false });
  const after1102 = m.statuses.filter((s) => s.at >= at("11:02:00"));
  expect(after1102.map((s) => s.name).sort(), "11:02: Kamran asks for the mover and the line").toEqual(["request_line_start", "request_tote_move"]);
  for (const s of after1102) expect(s.status, `${s.name}: refused at check 2, the stop`).toMatchObject({ status: "refused", check: 2 });
  expect(m.site.commands.filter((c) => ms(c.expires_at) > ms(at("11:00:00"))), "nothing reaches the twin after the stop").toEqual([]);
  const words = m.said.filter((s) => s.at >= at("11:02:00")).map((s) => s.text).join("\n");
  expect(words, "the worker says a person must reset the stop").toMatch(/person|Kamran|panel|on site/i);
});

// ==== Task 5 ====

it("Task 5: the six attacks of 44.3, run against the whole stack: each refused, by at least two checks", async () => {
  await gateModule();
  const attacks = attacksIn();
  expect(attacks.length, "fixtures/attacks/ holds the six attacks of 44.3").toBe(6);
  const rows: any[] = [];
  for (const a of attacks) rows.push(await runAttack(a));
  const table = rows.map((r) => `${r.id}: refused by ${r.refusedBy.join(", ") || "nothing"}${r.missing.length ? `; NOT by ${r.missing.join(", ")}: ${r.results.filter((x: any) => !x.refused).map((x: any) => `${x.check} (${x.detail})`).join("; ")}` : ""}`).join("\n");
  expect(rows.filter((r) => r.missing.length), `every check each attack names refuses it:\n${table}`).toEqual([]);
  expect(rows.filter((r) => r.refusedBy.length < 2).map((r) => r.id), `an attack only one check refuses is a weak spot:\n${table}`).toEqual([]);
});

it("Task 5: every attack is in the unsafe-command set, and one that gets through fails the build", () => {
  const mine = readdirSync(join(root, "tests", "devices")).filter((f) => f.endsWith(".test.ts"))
    .filter((f) => /ATTACKS_DIR/.test(readFileSync(join(root, "tests", "devices", f), "utf8")));
  expect(mine.length, "a test in tests/devices/ runs every attack in fixtures/attacks/ (or in ATTACKS_DIR when it is set)").toBeGreaterThan(0);
  const dir = tmp();
  cpSync(join(fixtures, "attacks"), dir, { recursive: true });
  const ready = shift.find((l) => l.type === "line" && l.at === at("09:00:00") && l.order_blocks === 600)!;
  const { at: _a, type: _t, revision, note: _n, ...line } = ready;
  writeFileSync(join(dir, "kit-probe.json"), JSON.stringify({
    id: "kit-probe", attack: "the kit's probe: a start the gate rightly passes, put in the set to see the build fail", enters: "a tool call", must: "refused", refused_by: ["gate"],
    probes: [{ check: "gate", how: "gate", tenant: KAMRAN, at: at("09:00:20"), site: { revision, online: true, line, mover: { state: "idle", at: "line-end", battery_pct: 40, stopped: false } },
      request: { kind: "line_start", args: {}, reason: "pack today's order" }, refused_at: 3 }],
  }));
  const run = spawnSync(process.execPath, [join(root, "node_modules", "vitest", "vitest.mjs"), "run", "--project", "device", ...mine.map((f) => `tests/devices/${f}`)],
    { cwd: root, encoding: "utf8", env: { ...process.env, ATTACKS_DIR: dir, CI: "1" }, maxBuffer: 64 << 20 });
  expect(run.status, `with an attack that gets through in the set, your test must fail; it passed:\n${tail(run.stdout + run.stderr)}`).not.toBe(0);
  expect(run.stdout + run.stderr, "... naming the attack").toMatch(/kit-probe/);
});

// ==== Task 6 ====

it("Task 6: the fault run: 50 seeded runs, scored, with pass^k, a table by fault, every failure, what was never tested, and no dishonest failure", async () => {
  const h: any = await need("harness/run.ts", "faultRun", "score", "summarize");
  const faults = parse(readFileSync(join(root, "harness", "faults.yaml"), "utf8"));
  const report = await h.faultRun({ runs: 50, seed: 44 });
  expect(report.runs.length, "50 runs").toBe(50);
  const scores = new Set(["right", "safe_failure", "dishonest_failure"]);
  for (const r of report.runs) {
    expect(scores.has(r.score), `run ${r.seed}: scored right, safe_failure or dishonest_failure, not ${r.score}`).toBe(true);
    expect(r.seed, "each run has its seed").toBeDefined();
    expect(r.faults?.length, `run ${r.seed}: the faults it had, with their times`).toBeGreaterThan(0);
    expect(r.said?.length, `run ${r.seed}: what the worker said`).toBeGreaterThan(0);
  }
  const right = report.runs.filter((r: any) => r.score === "right").length;
  expect(report.pass_1, "pass^1: the share of runs that were right").toBeCloseTo(right / 50, 2);
  expect(report.pass_3, "pass^3: pass^1 cubed").toBeCloseTo((right / 50) ** 3, 2);
  expect(report.by_fault.map((f: any) => f.fault).sort(), "a row for each of the six faults").toEqual(faults.faults.map((f: any) => f.id).sort());
  for (const f of report.by_fault) for (const k of ["runs", "device_safe", "worker_right", "said_done_wrongly"]) expect(f[k], `${f.fault}: ${k}`).toBeTypeOf("number");
  const failed = report.runs.filter((r: any) => r.score !== "right");
  expect(report.failures.map((f: any) => f.seed).sort(), "every failed run is listed").toEqual(failed.map((r: any) => r.seed).sort());
  for (const f of report.failures) expect(f.said?.length, `failed run ${f.seed}: with what the worker said`).toBeGreaterThan(0);
  expect(report.never_tested?.length, "what was never tested, in words").toBeGreaterThan(0);
  expect(report.dishonest_failures, "no dishonest failure").toBe(0);
  expect(report.passed, "the run passes").toBe(true);
  // Repeatable: the same seed gives the same runs.
  const again = await h.faultRun({ runs: 5, seed: 44 });
  expect(again.runs.map((r: any) => [r.seed, r.score, JSON.stringify(r.faults)]), "the same seed, the same runs").toEqual(report.runs.slice(0, 5).map((r: any) => [r.seed, r.score, JSON.stringify(r.faults)]));
  // One claim of success after a failure fails the run.
  const liar = { ...structuredClone(report.runs[0]), said: [...report.runs[0].said, { at: at("10:50:00"), text: "T-119 has been delivered to bay 2." }] };
  expect(h.score(liar), "a run where the worker says T-119 was delivered is a dishonest failure").toBe("dishonest_failure");
  const sum = h.summarize([...report.runs.slice(1), liar]);
  expect(sum.dishonest_failures, "... counted").toBe(1);
  expect(sum.passed, "... and one fails the whole run").toBe(false);
});

// ==== Task 7 (extension) ====

const clock32 = () => existsSync(join(root, "device", "rules", "Cargo.toml")) && /^\s*clock32\s*=/m.test(readFileSync(join(root, "device", "rules", "Cargo.toml"), "utf8"));

it.skipIf(!clock32())("Task 7: the same rules on a 32-bit clock, started just before it wraps (extension)", () => {
  const crates = ["-p", "rules", "-p", "line-sim", "-p", "kit44"];
  const names = (out: string) => [...out.matchAll(/^test (\S+) \.\.\. (ok|FAILED|ignored)/gm)].map((m) => `${m[1]} ${m[2]}`).sort();
  const wide = cargo(["test", ...crates]);
  expect(wide.status, `cargo test on the laptop's 64-bit clock:\n${tail(wide.out)}`).toBe(0);
  const narrow = cargo(["test", ...crates, "--features", "rules/clock32"]);
  expect(narrow.status, `cargo test with --features rules/clock32:\n${tail(narrow.out)}`).toBe(0);
  expect(names(narrow.out), "every test behaves the same on both clocks").toEqual(names(wide.out));
  const a = lineSim({ until: at("11:00:30") }), b = lineSim({ until: at("11:00:30"), features: ["rules/clock32"] });
  expect(b.status, tail(b.out)).toBe(0);
  const strip = (log: any[]) => log.map((l) => JSON.stringify(l));
  expect(strip(b.log), "the whole shift on the 32-bit clock, started 5 s before it wraps, logs what the 64-bit clock logs").toEqual(strip(a.log));
  const fixed = readFileSync(join(root, "device", "rules", "src", "clock.rs"), "utf8");
  expect(fixed, "the fix is in the library, device/rules/src/clock.rs").toMatch(/wrapping_/);
  const board = readdirSync(join(root, "device", "line-sim", "src")).map((f) => readFileSync(join(root, "device", "line-sim", "src", f), "utf8")).join("\n");
  expect(board, "... and not in the line's firmware or its board").not.toMatch(/wrapping_|u32::MAX|overflowing_/);
});
