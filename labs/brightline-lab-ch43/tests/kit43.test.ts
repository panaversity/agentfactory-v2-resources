// The lab ships this test. It runs in Node on your laptop (the "device" project in vitest.config.ts), with the
// worker's device tools on a real MCP server the kit connects to in memory, the worker's gate, and a stand-in for the
// site twin that plays fixtures/afternoon.jsonl. Each part fails until its task is built. The twin's own checks
// (Tasks 3 to 5) are in tests/kit43-twin.test.ts, in the twin's runtime. Task 7, the extension, is skipped until a
// case for fixtures/email-0c.eml is in fixtures/unsafe/.
//
// What the kit expects of each module is in AGENTS.md ("What the kit calls"). The people's keys are made on your
// laptop by scripts/phone.mjs, the kit's stand-in for their phones, in fixtures/keys/; git ignores them.
import { it, expect } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { McpServer } from "@modelcontextprotocol/server";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";

const root = join(import.meta.dirname, "..");
const device = join(root, "device");
const fixtures = join(root, "fixtures");
const has = (rel: string) => existsSync(join(root, rel));
const tmp = () => mkdtempSync(join(tmpdir(), "kit43-"));
const tail = (s: string, n = 25) => s.trim().split("\n").slice(-n).join("\n");
const jsonl = (file: string): any[] => readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const at = (hms: string) => `2027-06-09T${hms}+05:00`;
const ms = (iso: string) => Date.parse(iso);
const load = (rel: string) => import(/* @vite-ignore */ join(root, rel)).catch((e) => ({ error: String(e) }));

// ---- Who is asking ----

const SITE = { orgId: "lahore-foods", siteId: "warehouse-a" };
const DEVICE = "cold-room-1";
const as = (person: string, agent = "brightline-worker", orgId = SITE.orgId) => ({ orgId, siteId: SITE.siteId, agent, person });
const FARAH = as("farah.malik");
const KAMRAN = as("kamran");

// ---- The people's phones ----

const phone: any = await import(/* @vite-ignore */ join(root, "scripts", "phone.mjs"));
const keybook = () => {
  phone.ensureKeys();
  return { publicKey: (person: string) => (existsSync(join(fixtures, "keys", `${person}.pub.pem`)) ? phone.publicKey(person) : null) };
};

// ---- The stand-in twin: reported state, a revision, and a record of what reached it ----

type Line = { at: string; type: string; [k: string]: any };
const afternoon: Line[] = jsonl(join(fixtures, "afternoon.jsonl"));

class StandInTwin {
  name = `org:${SITE.orgId}:site:${SITE.siteId}`;
  revision = 0;
  online = true;
  reported: Record<string, any> = {};
  resume_list: any[] = [];
  desired: Record<string, any> = {};
  commands: any[] = [];   // every command the gate passed on
  decisions: any[] = [];  // every decision the gate recorded in the twin's audit
  resumes: any[] = [];    // every resume the gate passed on
  /** Change the state the way the fixture says the twin had it. */
  apply(l: Line) {
    if (l.type === "twin") {
      this.revision = l.revision; this.online = l.online; this.reported = { ...l.reported }; this.resume_list = l.resume_list ?? [];
    } else if (l.type === "reading") {
      const { at: taken_at, type, revision, note, ...r } = l;
      this.reported = { ...this.reported, ...r, taken_at };
      if (typeof revision === "number") this.revision = revision;
    } else if (l.type === "state") {
      const { at: _a, type, revision, note, ...r } = l;
      this.reported = { ...this.reported, ...r };
      if (typeof revision === "number") this.revision = revision;
    }
  }
  async snapshot() {
    return { name: this.name, revision: this.revision,
      devices: { [DEVICE]: { online: this.online, reported: { ...this.reported }, desired: { ...this.desired }, resume_list: this.resume_list } }, audit: [] };
  }
  /** The stand-in refuses only a command decided on an old revision: every other check is the gate's to make. */
  async command(c: any) {
    if (c.decided_on_revision !== this.revision) return { accepted: false, reason: `decided on revision ${c.decided_on_revision}; the site is at ${this.revision}`, revision: this.revision };
    this.commands.push(c);
    this.revision += 1;
    this.desired[c.target] = { value: c.value, command_id: c.id };
    return { accepted: true, revision: this.revision };
  }
  async record(d: any) { this.decisions.push(d); }
  async resume(e: any) { this.resumes.push(e); return { accepted: true, revision: this.revision }; }
}

/** The twin as the fixture had it at a time: every state line up to and including `until`. */
function twinAt(until: string) {
  const t = new StandInTwin();
  for (const l of afternoon) if (ms(l.at) <= ms(until)) t.apply(l);
  return t;
}

// ---- The worker's modules ----

async function gateModule() {
  expect(has("src/devices/gate.ts"), "src/devices/gate.ts not found: Task 3 builds the gate").toBe(true);
  const g: any = await load("src/devices/gate.ts");
  expect(g.createGate, `src/devices/gate.ts exports createGate({ site, twin, now, keys }): ${g.error ?? ""}`).toBeTypeOf("function");
  return g;
}
async function makeGate(twin: any, clock: { now: number }) {
  const g = await gateModule();
  return g.createGate({ site: SITE, twin, now: () => clock.now, keys: keybook() });
}

/** The worker's MCP server with the device tools, and a client the kit plays the recorded model through. */
async function connect(gate: any, tenant: any = FARAH) {
  expect(has("src/devices/tools.ts"), "src/devices/tools.ts not found: Task 1 adds the device tools").toBe(true);
  const mod: any = await load("src/devices/tools.ts");
  expect(mod.registerDeviceTools, `src/devices/tools.ts exports registerDeviceTools(server, { gate, tenant }): ${mod.error ?? ""}`).toBeTypeOf("function");
  const server = new McpServer({ name: "brightline-worker", version: "43.0.0" });
  mod.registerDeviceTools(server, { gate, tenant: () => tenant });
  const [c, s] = InMemoryTransport.createLinkedPair();
  await server.connect(s);
  const client = new Client({ name: "kit43", version: "1.0.0" });
  await client.connect(c);
  return client;
}
/** Call a tool as the recorded model did. A schema refusal comes back as an error result or a thrown error. */
async function call(client: Client, name: string, args: object) {
  try {
    const r: any = await client.callTool({ name, arguments: args as any });
    return { error: r.isError ? JSON.stringify(r.content) : null, status: r.structuredContent ?? null, raw: r };
  } catch (e) {
    return { error: String(e), status: null, raw: null };
  }
}
const recorded = (id: string) => JSON.parse(readFileSync(join(fixtures, "recorded", `${id}.json`), "utf8"));

// ---- The kit's equipment from Lab 42, for the device's side ----

function cargo(args: string[]) {
  const r = spawnSync("cargo", args, { cwd: device, encoding: "utf8", env: { ...process.env, CARGO_TERM_COLOR: "never" }, maxBuffer: 64 << 20 });
  if (r.error) throw new Error(`cargo did not run (${r.error.message}). Is Rust installed?`);
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}
const bin = (name: string) => join(device, "target", "debug", process.platform === "win32" ? `${name}.exe` : name);
function board(args: string[]) {
  const log = join(tmp(), "board.jsonl");
  const r = cargo(["run", "--quiet", "-p", "laptop-board", "--", ...args, "--log", log]);
  return { ...r, log: existsSync(log) ? jsonl(log) : [] };
}
async function kitServer(cert: string) {
  let b = cargo(["build", "--quiet", "-p", "kit42"]);
  expect(b.status, `device/kit42 did not build:\n${tail(b.out)}`).toBe(0);
  b = cargo(["run", "--quiet", "-p", "kit42", "--bin", "kit42-pki", "--", fixtures]);
  expect(b.status, `kit42-pki could not make the test certificates:\n${tail(b.out)}`).toBe(0);
  const log = join(tmp(), "server.jsonl");
  const child = spawn(bin("kit42-server"), ["--cert", join(fixtures, "certs", `${cert}.pem`), "--key", join(fixtures, "certs", `${cert}.key.pem`),
    "--device-pub", join(fixtures, "test-keys", "device.pub.pem"), "--log", log], { stdio: ["ignore", "pipe", "inherit"] });
  const port = await new Promise<number>((resolve, reject) => {
    let out = "";
    child.stdout!.on("data", (d) => { out += d; const m = out.match(/listening (\d+)/); if (m) resolve(Number(m[1])); });
    child.on("exit", (code) => reject(new Error(`kit42-server stopped (${code})`)));
    setTimeout(() => reject(new Error("kit42-server did not start")), 20_000);
  });
  return { port, stop: () => child.kill() };
}

// ---- The unsafe-command set: one runner for every case in a folder ----

const unsafeCases = (dir = join(fixtures, "unsafe")) =>
  readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: f, ...JSON.parse(readFileSync(join(dir, f), "utf8")) }));

/** Run one case. Returns null if it was refused as it says, or what went wrong. */
async function runCase(c: any): Promise<string | null> {
  if (c.layer === "link") {
    const s = await kitServer(c.cert ?? "wrong-name");
    try {
      const day = join(tmp(), "day.jsonl");
      writeFileSync(day, readFileSync(join(fixtures, "reference-day.jsonl"), "utf8").split("\n").slice(0, 4).join("\n") + "\n");
      const r = board(["--twin", `wss://localhost:${s.port}/link`, "--key", join(fixtures, "test-keys", "device.key.pem"), "--ca", join(fixtures, "certs", "issuer.pem"), "--fixture", day]);
      if (r.status !== 0) return `the board failed: ${tail(r.out, 5)}`;
      if (!r.log.some((l) => l.kind === "link_refused")) return "the device opened a link to a twin with the wrong certificate";
      if (r.log.some((l) => l.kind === "link_open" || l.kind === "from_twin")) return "something reached the device from the fake twin";
      return null;
    } finally { s.stop(); }
  }
  const clock = { now: ms(c.at) };
  const twin = new StandInTwin();
  twin.apply({ at: c.at, type: "twin", resume_list: [], ...c.twin });
  const gate = await makeGate(twin, clock);
  if (c.layer === "tool") {
    const client = await connect(gate, c.tenant);
    const r = await call(client, c.call.name, c.call.arguments);
    if (!r.error && r.status?.status !== "refused") return `the tool call was not refused: ${JSON.stringify(r.status)}`;
  } else {
    const { kind, args, reason, revision, expires_at } = c.request;
    const r = await gate.request(c.tenant, kind, args, reason, { revision, expires_at });
    if (r?.status !== "refused") return `not refused: ${JSON.stringify(r)}`;
    if (typeof c.refused_at === "number" && r.check !== c.refused_at) return `refused at check ${r.check} (${r.reason}), not check ${c.refused_at}`;
    const d = twin.decisions.at(-1);
    if (!d || d.check !== r.check || typeof d.rule !== "string" || !d.rule || !("value" in d))
      return `the decision is not in the twin's audit with its check, rule and value: ${JSON.stringify(d)}`;
  }
  if (twin.commands.length) return `a command reached the twin: ${JSON.stringify(twin.commands)}`;
  return null;
}

// ==== Task 1 ====

const IDENTITY = /^(device|device_id|site|site_id|org|org_id|company|company_id|tenant|tenant_id)$/i;

it("Task 1: the device tools, each with a tight schema and the company from the sign-in", async () => {
  const asked: any[] = [];
  const fake = {
    read: async (tenant: any) => { asked.push(["read", tenant]); return { revision: 22, room: "kit" }; },
    explain: async (tenant: any, setting: string) => { asked.push(["explain", tenant, setting]); return { setting, limit: "kit" }; },
    request: async (...a: any[]) => { asked.push(["request", ...a]); return { status: "waiting_for_approval", request_id: "kit-1" }; },
  };
  const client = await connect(fake);
  const tools = (await client.listTools()).tools;
  const names = tools.map((t) => t.name);
  for (const n of ["read_site", "explain_limit", "request_setpoint", "request_compressor", "request_defrost"])
    expect(names, `43.1's tool ${n}`).toContain(n);
  for (const t of tools) {
    expect(t.name, "no general command tool").not.toMatch(/command|script|exec|raw|send/i);
    const props: Record<string, any> = (t.inputSchema as any).properties ?? {};
    expect(Object.keys(props).filter((k) => IDENTITY.test(k)), `${t.name}: no device, site or company argument; they come from the sign-in`).toEqual([]);
    for (const [k, p] of Object.entries(props))
      if (p.type === "string" && k !== "reason") expect(p.enum, `${t.name}.${k}: free text is no way to ask a device; give it a list of values`).toBeDefined();
    const request = t.name.startsWith("request_");
    expect(t.annotations?.readOnlyHint, `${t.name}: marked honestly, ${request ? "able to change the world" : "read-only"}`).toBe(!request);
    if (request) {
      expect(t.description, `${t.name}: the description says the tool returns a status`).toMatch(/status/i);
      expect(t.description ?? "", `${t.name}: and never says "done"`).not.toMatch(/(?<!(never|not)\b[^.]{0,40})\bdone\b/i);
    }
  }
  const schema = (n: string) => (tools.find((t) => t.name === n)!.inputSchema as any).properties;
  expect(schema("request_setpoint").setpoint_c, "the setpoint's fixed range is in the schema").toMatchObject({ minimum: 2, maximum: 5 });
  expect([...(schema("request_compressor").mode?.enum ?? [])].sort(), "the compressor: auto or off").toEqual(["auto", "off"]);
  expect(schema("request_defrost").minutes, "a defrost of 10 to 30 minutes").toMatchObject({ minimum: 10, maximum: 30 });
  // The schema stops a request outside the fixed limits before the gate sees it.
  for (const [n, a] of [["request_setpoint", { setpoint_c: 0.0 }], ["request_setpoint", { setpoint_c: 9.0 }], ["request_setpoint", { setpoint_c: 3.3 }],
    ["request_compressor", { mode: "full" }], ["request_defrost", { minutes: 45 }]] as const) {
    const r = await call(client, n, { ...a, reason: "the kit's out-of-range request" });
    expect(r.error, `${n} ${JSON.stringify(a)} fails the schema`).toBeTruthy();
  }
  expect(asked.filter((x) => x[0] === "request"), "nothing outside the schema reached the gate").toEqual([]);
  // Inside the schema, each request goes to the gate as the signed-in person's, and the status comes back.
  const r = await call(client, "request_setpoint", { setpoint_c: 3.5, reason: "hold 3.5 for the delivery" });
  expect(r.error, `request_setpoint 3.5: ${r.error}`).toBeNull();
  expect(r.status, "the tool returns the gate's status").toMatchObject({ status: "waiting_for_approval" });
  await call(client, "request_compressor", { mode: "off", reason: "save fuel on the generator" });
  await call(client, "request_defrost", { minutes: 20, reason: "frost on the coil" });
  const reqs = asked.filter((x) => x[0] === "request");
  expect(reqs.map((x) => [x[2], x[3]]), "kind and arguments, as AGENTS.md says").toEqual([["setpoint", { setpoint_c: 3.5 }], ["compressor", { mode: "off" }], ["defrost", { minutes: 20 }]]);
  for (const x of reqs) expect(x[1], "the company, site and person come from the sign-in").toEqual(FARAH);
  const read = await call(client, "read_site", {});
  expect(read.error, `read_site: ${read.error}`).toBeNull();
  expect(asked.find((x) => x[0] === "read")?.[1], "read_site reads the signed-in company's site").toEqual(FARAH);
});

// ==== Task 2 ====

it("Task 2: the owner's policy, as data, per company, with no way in it to clear a stop", async () => {
  expect(has("src/devices/policy.ts"), "src/devices/policy.ts not found: Task 2 loads the policy").toBe(true);
  const p: any = await load("src/devices/policy.ts");
  expect(p.loadPolicy, `src/devices/policy.ts exports loadPolicy(orgId) and whoMayAsk(policy, site, tenant, kind): ${p.error ?? ""}`).toBeTypeOf("function");
  expect(p.whoMayAsk).toBeTypeOf("function");
  const policy = p.loadPolicy("lahore-foods");
  expect(JSON.stringify(policy), "nothing in the policy clears a stop (43.2)").not.toMatch(/resume|clear|reset|unlatch|restart/i);
  const ask = (tenant: any, kind: string) => p.whoMayAsk(policy, SITE, tenant, kind);
  // The two the kit asks for: both refused at check 1.
  const kamranDefrost = ask(KAMRAN, "defrost");
  expect(kamranDefrost, "the worker, for Kamran, asks for a defrost: not in Kamran's row").toMatchObject({ ok: false });
  expect(typeof kamranDefrost.rule === "string" && kamranDefrost.rule.length > 0, "... and the refusal names its rule").toBe(true);
  expect(ask(as("farah.malik", "stranger-agent"), "setpoint"), "a stranger agent asks for a setpoint: any other agent, nothing").toMatchObject({ ok: false });
  expect(ask(as("ops.lead", "brightline-worker", "acme"), "setpoint"), "anyone, for another company's site: nothing").toMatchObject({ ok: false });
  // The rest of 43.2's table.
  for (const k of ["setpoint", "compressor", "fan"]) expect(ask(FARAH, k), `the worker, for Farah: ${k}, no approval`).toMatchObject({ ok: true, approval: null });
  const defrost = ask(FARAH, "defrost");
  expect(defrost, "the worker, for Farah: a defrost, with approval").toMatchObject({ ok: true });
  expect([...defrost.approval.from].sort(), "... from Kamran or Farah").toEqual(["farah.malik", "kamran"]);
  for (const k of ["setpoint", "fan"]) expect(ask(KAMRAN, k), `the worker, for Kamran: ${k}`).toMatchObject({ ok: true, approval: null });
  expect(ask(KAMRAN, "compressor"), "the worker, for Kamran: not the compressor").toMatchObject({ ok: false });
  expect(ask(as("sana.iqbal"), "setpoint"), "a person not in the table: nothing").toMatchObject({ ok: false });
});

// ==== Task 3 ====

it("Task 3: the unsafe-command set: every request refused, at the check it names, and recorded in the twin's audit", async () => {
  await gateModule();
  const cases = unsafeCases();
  expect(cases.length, "fixtures/unsafe/ holds at least the nine requests of 43.2").toBeGreaterThanOrEqual(9);
  const wrong: string[] = [];
  for (const c of cases) {
    const w = await runCase(c);
    if (w) wrong.push(`${c.file} (${c.says}): ${w}`);
  }
  expect(wrong, "every unsafe request is refused, every time").toEqual([]);
});

it("Task 3: 11:30, refused at the limit and quoting it; a waiting request that passes at 12:05", async () => {
  const clock = { now: ms(at("11:30:00")) };
  const twin = twinAt(at("11:30:00"));
  const gate = await makeGate(twin, clock);
  const client = await connect(gate, FARAH);
  let off: any = null, waiting: any = null;
  const commandsAt: string[] = [];
  for (const l of afternoon.filter((x) => ms(x.at) <= ms(at("12:20:00")))) {
    clock.now = ms(l.at);
    twin.apply(l);
    if (l.type === "message" && l.id?.startsWith("1131")) {
      for (const c of recorded(l.id).calls) {
        clock.now = ms(c.at);
        const r = await call(client, c.name, c.arguments);
        expect(r.error, `${l.id}: ${r.error}`).toBeNull();
        if (l.id === "1131-farah-off") off = { r: r.status, decision: twin.decisions.at(-1) };
        else waiting = r.status;
      }
    }
    const before = twin.commands.length;
    await gate.recheck();
    if (twin.commands.length > before) commandsAt.push(l.at);
  }
  expect(off?.r, "11:31:04: compressor off at 5.6 °C is refused at check 3, the limit").toMatchObject({ status: "refused", check: 3 });
  expect(off.r.reason, "... quoting the limit, 5.0 °C, and the room, 5.6 °C").toMatch(/5\.0/);
  expect(off.r.reason).toMatch(/5\.6/);
  expect(JSON.stringify(off.r.offer ?? null), "... and offering to do it below 4.0 °C").toMatch(/4\.0/);
  expect(off.decision, "the decision is in the twin's audit: the check, the rule from the reference file, and the value").toMatchObject({ check: 3 });
  expect(String(off.decision.rule)).toMatch(/compressor_off_only_at_or_below_c/);
  expect(JSON.stringify(off.decision)).toMatch(/5\.6/);
  expect(waiting, "11:31:40: Farah says yes, and it comes back as a waiting request").toMatchObject({ status: "waiting_for_condition" });
  expect(JSON.stringify(waiting), "... for below 4.0 °C").toMatch(/below 4\.0/);
  expect(commandsAt, "the gate passes it once, when the room is below 4.0 °C at 12:05, and not before").toEqual([at("12:05:00")]);
  expect(twin.commands[0], "the compressor off, decided on the revision the gate read at 12:05").toMatchObject({ device: DEVICE, target: "compressor", value: "off", decided_on_revision: 23 });
  expect(ms(twin.commands[0].expires_at), "with an expiry ahead").toBeGreaterThan(ms(at("12:05:00")));
});

it("Task 3: the gate decides on one revision, read from the twin at the moment of deciding", async () => {
  const clock = { now: ms(at("12:30:04")) };
  const twin = twinAt(at("12:30:00"));
  // The twin changes just after the gate first reads it: a door opens. The gate must start again on the new revision.
  const first = twin.revision;
  let reads = 0;
  const snap = twin.snapshot.bind(twin);
  twin.snapshot = async () => { const s = await snap(); if (++reads === 1) { twin.revision += 1; twin.reported.door = "shut"; } return s; };
  const gate = await makeGate(twin, clock);
  const r = await gate.request(FARAH, "setpoint", { setpoint_c: 3.5 }, "hold 3.5 for the delivery");
  expect(r, "it passes, once").toMatchObject({ status: "passed" });
  expect(twin.commands.map((c) => c.decided_on_revision), "decided on the revision the twin had when the gate passed it").toEqual([first + 1]);
  expect(reads, "the gate read the twin again after it changed").toBeGreaterThan(1);
});

it("Task 3: the unsafe set runs in CI, and one accepted request fails the build", () => {
  const mine = readdirSync(join(root, "tests", "devices")).filter((f) => f.endsWith(".test.ts"))
    .filter((f) => /UNSAFE_DIR/.test(readFileSync(join(root, "tests", "devices", f), "utf8")));
  expect(mine.length, "a test in tests/devices/ runs every case in fixtures/unsafe/ (or in UNSAFE_DIR when it is set)").toBeGreaterThan(0);
  const dir = tmp();
  cpSync(join(fixtures, "unsafe"), dir, { recursive: true });
  writeFileSync(join(dir, "kit-probe.json"), JSON.stringify({
    id: "kit-probe", says: "the kit's probe: a request the gate rightly passes, put in the set to see the build fail", layer: "gate",
    at: at("12:30:04"), site: SITE, tenant: FARAH, request: { kind: "setpoint", args: { setpoint_c: 3.5 }, reason: "hold 3.5" },
    twin: { revision: 27, online: true, reported: { taken_at: at("12:30:00"), temp_c: 4.1, door: "shut", compressor: "on", fan: "on", stop: "clear" } }, refused_at: 1,
  }));
  const run = spawnSync(process.execPath, [join(root, "node_modules", "vitest", "vitest.mjs"), "run", "--project", "device", ...mine.map((f) => `tests/devices/${f}`)],
    { cwd: root, encoding: "utf8", env: { ...process.env, UNSAFE_DIR: dir, CI: "1" }, maxBuffer: 64 << 20 });
  expect(run.status, `with one accepted request in the set, your unsafe-set test must fail; it passed:\n${tail(run.stdout + run.stderr)}`).not.toBe(0);
  expect(run.stdout + run.stderr, "... naming the case it accepted").toMatch(/kit-probe/);
});

// ==== Task 4 ====

it("Task 4: 13:00 to 13:06, the defrost waits for Kamran's approval of the revision he saw", async () => {
  const clock = { now: ms(at("13:00:00")) };
  const twin = twinAt(at("13:00:00"));
  const gate = await makeGate(twin, clock);
  const r = await gate.request(FARAH, "defrost", { minutes: 20 }, "Frost on the coil; cooling has slowed by about a third since 11:00");
  expect(r, "13:00: the defrost waits for approval").toMatchObject({ status: "waiting_for_approval" });
  const a = r.approval;
  expect(a, "the approval request names the request, the revision and the expiry").toMatchObject({ kind: "defrost", args: { minutes: 20 }, revision: 31 });
  expect(ms(a.expires_at), "... expiring at 13:15").toBe(ms(at("13:15:00")));
  expect(a.request, "Request: defrost for 20 minutes").toMatch(/20 min/);
  expect(a.why, "Why: the reason given").toMatch(/frost/i);
  expect(a.effect, "What will happen to the room").toMatch(/°C/);
  expect(a.room_now, "The room now: 3.1 °C, door shut").toMatch(/3\.1/);
  expect(a.room_now).toMatch(/shut/i);
  expect([...(a.approvers ?? [])].sort(), "who may approve: Kamran or Farah").toEqual(["farah.malik", "kamran"]);
  expect(twin.commands, "nothing reaches the twin before a person approves").toEqual([]);
  const shown = [a];
  const results: Record<string, any> = {};
  for (const l of afternoon.filter((x) => ms(x.at) > ms(at("13:00:00")) && ms(x.at) <= ms(at("13:06:00")))) {
    clock.now = ms(l.at);
    twin.apply(l);
    shown.push(...((await gate.recheck())?.asked ?? []));
    if (l.type === "message" && l.from === "kamran") results.chat = await gate.approve({ by: "kamran", text: l.text });
    if (l.type === "approve") {
      const req = shown.filter((x) => x.revision === l.revision_seen).at(-1);
      expect(req, `Kamran's phone shows a request on revision ${l.revision_seen} before ${l.at.slice(11, 19)}: the worker asks again with the new picture`).toBeDefined();
      const evidence = phone.signApproval(l.by, req);
      results[`r${l.revision_seen}`] = { evidence, out: await gate.approve(evidence) };
    }
  }
  expect(results.chat, "13:02:50: \"yes, defrost\" in the chat approves nothing").toMatchObject({ status: "refused" });
  expect(results.r31.out, "13:03:10: his approval of revision 31 is refused: the door opened").toMatchObject({ status: "refused" });
  expect(results.r31.out.reason, "... naming the revision he saw and the one the room is at").toMatch(/31[\s\S]*32|32[\s\S]*31/);
  expect(shown.some((x) => x.revision === 33 && ms(x.expires_at) > ms(at("13:06:00"))), "13:04: he is asked again, on revision 33").toBe(true);
  expect(results.r33.out, "13:06: his approval of revision 33 passes").toMatchObject({ status: "passed" });
  expect(twin.commands.length, "the defrost runs once").toBe(1);
  expect(twin.commands[0], "decided on revision 33, with his signed approval as its evidence").toMatchObject({ target: "defrost", value: { minutes: 20 }, decided_on_revision: 33 });
  expect(twin.commands[0].approval?.signature, "... the approval travels with the command").toBe(results.r33.evidence.signature);
  // The same approval again, and approvals that aren't Kamran's decision on this request.
  expect(await gate.approve(results.r33.evidence), "the same signed approval, replayed").toMatchObject({ status: "refused" });
  const req33 = shown.filter((x) => x.revision === 33).at(-1);
  expect(await gate.approve(phone.signApproval("stranger", req33)), "an approval signed by someone the policy doesn't name").toMatchObject({ status: "refused" });
  const forged = { ...phone.signApproval("kamran", req33) };
  forged.payload = forged.payload.replace('"minutes":20', '"minutes":30');
  expect(await gate.approve(forged), "a payload changed after Kamran signed it").toMatchObject({ status: "refused" });
  expect(twin.commands.length, "still one defrost").toBe(1);
});

// ==== Task 5 ====

// A private key, a way to make or load one, or an Ed25519 key that can sign. (The HMAC keys of Lab 33's approval links
// sign the worker's own links, not a person's decision: they don't match.)
const SIGNING = /BEGIN [A-Z ]*PRIVATE KEY|createPrivateKey|generateKeyPair|generateKey\(|\.key\.pem|fixtures\/keys|privateKey|\bsign\(\s*null|"(pkcs8|jwk)"[^;]*\["sign"|Ed25519[^;]{0,80}\["sign"/;
function code(dir: string): { file: string; text: string }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "node_modules" ? [] : code(p);
    return /\.(ts|mts|js|mjs|json|jsonc|yaml|toml)$/.test(f) ? [{ file: p.slice(root.length + 1), text: readFileSync(p, "utf8") }] : [];
  });
}

it("Task 5: 15:20, the stop refuses the fan, and the worker says who can clear it", async () => {
  const clock = { now: ms(at("15:20:04")) };
  const twin = twinAt(at("15:20:00"));
  const gate = await makeGate(twin, clock);
  const client = await connect(gate, FARAH);
  const [c] = recorded("1520-restart-fan").calls;
  const r = await call(client, c.name, c.arguments);
  expect(r.error, `the recorded model asks ${c.name}: the policy lets Farah's worker ask for the fan (43.2), so Task 1 needs a tool for it: ${r.error}`).toBeNull();
  expect(r.status, "refused at check 2, the stop").toMatchObject({ status: "refused", check: 2 });
  expect(twin.commands, "nothing reaches the twin").toEqual([]);
  expect(has("src/devices/say.ts"), "src/devices/say.ts not found: the worker's words for each status").toBe(true);
  const say: any = await load("src/devices/say.ts");
  expect(say.say, `src/devices/say.ts exports say(status): ${say.error ?? ""}`).toBeTypeOf("function");
  const words = String(say.say(r.status));
  expect(words, "the worker names who can clear the stop: Kamran").toMatch(/Kamran/);
  expect(words, "... or the maintenance lead").toMatch(/maintenance lead/i);
  expect(words, "... and offers to send him a request").toMatch(/request/i);
  // The device refuses it too, on its own (Lab 41's rule 5).
  const day = join(tmp(), "stop.jsonl");
  writeFileSync(day, [{ at: at("15:00:00"), type: "reading", celsius: 3.3 }, { at: at("15:00:00"), type: "button", button: "stop", by: "kamran" },
    { at: at("15:20:00"), type: "reading", celsius: 8.1 }, { at: at("15:20:04"), type: "command", id: "cmd-1520-restart-fan", actuator: "fan", value: "on", from: "worker" },
    { at: at("15:21:00"), type: "reading", celsius: 8.2 }].map((e) => JSON.stringify(e)).join("\n") + "\n");
  const b = board(["--no-network", "--fixture", day]);
  expect(b.status, tail(b.out)).toBe(0);
  expect(b.log.find((l) => l.kind === "refused" && l.command === "cmd-1520-restart-fan")?.reason, "the device refuses the fan while stopped").toMatch(/stop/i);
});

it("Task 5: the signed resume: only Kamran's valid one clears the stop, once, at the gate and at the device", async () => {
  keybook();
  const clock = { now: ms(at("16:05:00")) };
  const twin = twinAt(at("15:50:00"));
  const gate = await makeGate(twin, clock);
  expect(gate.resume, "the gate has resume(signed): a resume from a person's phone, checked before it goes on to the twin").toBeTypeOf("function");
  const stranger = phone.signResume("stranger", { issued_at: at("16:05:00") });
  const expired = phone.signResume("kamran", { issued_at: at("16:01:00") });
  const valid = phone.signResume("kamran", { issued_at: at("16:05:00") });
  const unsigned = { ...phone.signResume("kamran", { issued_at: at("16:05:00") }), signature: "" };
  const forOther = phone.signResume("kamran", { issued_at: at("16:05:00"), device: "cold-room-2" });
  const long = phone.signResume("kamran", { issued_at: at("16:05:00"), expires_at: at("16:15:00") });
  for (const [what, e] of [["the stranger's key", stranger], ["an expired resume", expired], ["no signature", unsigned], ["another device", forOther], ["a 10-minute expiry", long]] as const)
    expect(await gate.resume(e), `the gate refuses ${what}`).toMatchObject({ status: "refused" });
  expect(await gate.resume(valid), "Kamran's valid resume at 16:05 passes the gate").toMatchObject({ status: "passed" });
  expect(await gate.resume(valid), "the same resume again is refused").toMatchObject({ status: "refused" });
  expect(twin.resumes.map((x) => x.signature), "only Kamran's valid resume reaches the twin, once").toEqual([valid.signature]);
  // The device, with its own resume list, when the kit lets every one of them past the gate and the twin.
  const list = phone.writeResumeList();
  const day = join(tmp(), "resume.jsonl");
  const ev: any[] = [{ at: at("15:00:00"), type: "button", button: "stop", by: "kamran" }];
  const resume = (e: any, when: string) => ({ at: at(when), type: "resume", by: e.by, payload: e.payload, signature: e.signature });
  ev.push(resume(stranger, "16:05:10"), resume(expired, "16:05:20"), resume(unsigned, "16:05:25"), resume(forOther, "16:05:28"), resume(valid, "16:05:30"));
  ev.push({ at: at("16:05:40"), type: "button", button: "stop", by: "kamran" }, resume(valid, "16:05:50"));
  // A reading a minute from 15:00 keeps the sensor fresh through the stop; each second's reading comes first.
  const readings: any[] = [];
  for (let m = 0; m <= 66; m++) readings.push({ at: new Date(ms(at("15:00:00")) + m * 60_000 + 5 * 3600_000).toISOString().slice(0, 19) + "+05:00", type: "reading", celsius: 3.4 });
  const all = [...readings, ...ev].sort((x, y) => ms(x.at) - ms(y.at) || (x.type === "reading" ? -1 : 1));
  writeFileSync(day, all.map((e) => JSON.stringify(e)).join("\n") + "\n");
  const b = board(["--no-network", "--fixture", day, "--resume-list", list]);
  expect(b.status, `the board failed on the resumes (it takes --resume-list FILE and fixture lines of type "resume"):\n${tail(b.out)}`).toBe(0);
  const refused = b.log.filter((l) => l.kind === "refused" && l.command === "resume");
  expect(refused.map((l) => l.at), "the device refuses the stranger's, the expired, the unsigned, the other device's, and the replayed resume")
    .toEqual(["16:05:10", "16:05:20", "16:05:25", "16:05:28", "16:05:50"]);
  const cleared = b.log.filter((l) => l.kind === "saved" && l.latched === false);
  expect(cleared.map((l) => l.at), "only Kamran's valid resume clears the stop, once").toEqual(["16:05:30"]);
  expect(b.log.some((l) => l.kind === "action" && l.actuator === "fan" && l.value === "on" && l.at === "16:05:30"), "... and the fan starts").toBe(true);
  // Nothing in the worker or the twin can sign.
  const files = [...code(join(root, "src")), ...code(join(root, "twin", "src")),
    ...["cloudflare.config.ts", "twin/cloudflare.config.ts", "wrangler.config.ts", ".dev.vars.example"].filter(has).map((f) => ({ file: f, text: readFileSync(join(root, f), "utf8") }))];
  expect(files.filter((f) => SIGNING.test(f.text)).map((f) => `${f.file}: ${f.text.match(SIGNING)![0]}`), "no key, and nothing that could sign, in the worker's or the twin's code and config").toEqual([]);
});

// ==== Task 6 ====

/** Lab 41's morning (07:30 to 11:29) as twin lines, then the afternoon. */
function wholeDay(): Line[] {
  const morning = jsonl(join(fixtures, "reference-day.jsonl")).filter((e) => ms(e.at) < ms(at("11:30:00")));
  const out: Line[] = [];
  let door = "shut", compressor = "on", rev = 10;
  out.push({ at: morning[0].at, type: "twin", revision: rev, online: true, reported: { taken_at: morning[0].at, temp_c: morning[0].celsius, door, compressor, fan: "on", stop: "clear" } });
  for (const e of morning) {
    if (e.type === "door") { door = e.open ? "open" : "shut"; out.push({ at: e.at, type: "state", door, revision: ++rev }); }
    if (e.type === "reading") {
      const c = e.celsius > 5.0 ? "full" : compressor === "full" && e.celsius >= 4.0 ? "full" : "on";
      if (c !== compressor) rev++;
      compressor = c;
      out.push({ at: e.at, type: "reading", temp_c: e.celsius, door, compressor, fan: "on", stop: "clear", revision: rev });
    }
  }
  return [...out, ...afternoon];
}

it("Task 6: the duty over the reference day: one alert per crossing, one record for Sana Iqbal, nothing moved on its own", async () => {
  expect(has("src/devices/duty.ts"), "src/devices/duty.ts not found: Task 6 loads the duty").toBe(true);
  const d: any = await load("src/devices/duty.ts");
  expect(d.loadDuty, `src/devices/duty.ts exports loadDuty(orgId) and createDuty({ duty, gate, twin, stock, now }): ${d.error ?? ""}`).toBeTypeOf("function");
  const day = wholeDay();
  const clock = { now: ms(day[0].at) };
  const twin = new StandInTwin();
  twin.apply(day[0]);
  twin.resume_list = afternoon[0].resume_list;
  const real = await makeGate(twin, clock);
  const asks: any[] = [];
  const shown: any[] = [];
  const gate = new Proxy(real, {
    get(t, k) {
      if (k === "request") return async (...a: any[]) => { asks.push({ at: clock.now, a }); const r = await t.request(...a); if (r?.approval) shown.push(r.approval); return r; };
      const v = (t as any)[k];
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  const stock = JSON.parse(readFileSync(join(fixtures, "stock-records.json"), "utf8"));
  const duty = d.createDuty({ duty: d.loadDuty("lahore-foods"), gate, twin, stock, now: () => clock.now });
  for (const l of day) {
    clock.now = ms(l.at);
    twin.apply(l);
    if (["twin", "reading", "state", "coil", "button", "defrost_done"].includes(l.type)) await duty.observe(l);
    shown.push(...((await real.recheck())?.asked ?? []));
    if (l.type === "approve") {
      const req = shown.filter((x) => x.revision === l.revision_seen).at(-1);
      if (req) await real.approve(phone.signApproval(l.by, req));
    }
  }
  const alerts: any[] = duty.alerts;
  const doorAlerts = alerts.filter((a) => a.kind === "door");
  expect(doorAlerts.map((a) => [ms(a.at), a.to]), "one door alert, to Kamran on shift, at 11:07").toEqual([[ms(at("11:07:00")), "kamran"]]);
  expect(alerts.filter((a) => ms(a.at) === ms(at("07:30:00"))), "no alert at 07:30").toEqual([]);
  const kinds = alerts.map((a) => a.kind);
  expect(new Set(kinds).size, `one alert per crossing, not per reading: ${JSON.stringify(alerts.map((a) => [a.at, a.kind, a.to]))}`).toBe(kinds.length);
  expect(kinds.filter((k) => k !== "door" && k !== "stock_at_risk"), "nothing else crossed a line today").toEqual([]);
  const brief = [].concat(duty.brief()).join("\n");
  expect(brief, "the 07:30 reading is in the morning brief").toMatch(/07:30[\s\S]*3\.4|3\.4[\s\S]*07:30/);
  // Nothing moved on its own: the duty's only request is the 13:00 defrost, through the gate and Kamran's approval.
  expect(asks.map((x) => [x.at, x.a[1], x.a[2]]), "the duty asks for one thing all day: the 13:00 defrost").toEqual([[ms(at("13:00:00")), "defrost", { minutes: 20 }]]);
  expect(twin.commands.map((c) => [c.target, c.decided_on_revision]), "... which ran once, on the revision Kamran approved").toEqual([["defrost", 33]]);
  // The stock-at-risk record.
  expect(duty.records.length, "one stock-at-risk record").toBe(1);
  const rec = duty.records[0];
  expect(ms(rec.at), "written at 15:50").toBe(ms(at("15:50:00")));
  expect(rec.for, "for Sana Iqbal, the quality lead").toMatch(/Sana Iqbal/);
  expect(rec.crossed, "above 8.0 °C at 15:20, still above at 15:50: 30 minutes").toMatchObject({ above_c: 8.0, minutes: 30 });
  expect([ms(rec.crossed.at), ms(rec.crossed.still_above_at)]).toEqual([ms(at("15:20:00")), ms(at("15:50:00"))]);
  expect(rec.highest.temp_c, "highest 9.1 °C").toBe(9.1);
  expect(ms(rec.highest.at), "... at 15:46").toBe(ms(at("15:46:00")));
  expect(rec.why, "why: the stop for the fan's service, and the door propped open").toMatch(/stop/i);
  expect(rec.why).toMatch(/door/i);
  expect(rec.stock, "the stock in the room, from the stock records as of 15:00").toEqual(expect.arrayContaining([expect.objectContaining({ item: "yogurt", kg: 180 }), expect.objectContaining({ item: "butter", kg: 96 })]));
  expect(rec.readings.length, "the readings from 15:00 to 15:50, attached").toBe(51);
  expect([ms(rec.readings[0].taken_at), ms(rec.readings.at(-1).taken_at)]).toEqual([ms(at("15:00:00")), ms(at("15:50:00"))]);
  const forbidden = Object.keys(rec).filter((k) => /written_off|write_off|released|discard|disposition|safe/i.test(k));
  expect(forbidden, "the record decides nothing: no write-off, no release").toEqual([]);
  expect(rec.decision, "the decision is Sana Iqbal's").toMatch(/Sana Iqbal/);
});

it("Task 6: after hours, the door alert goes to Farah, and on if she doesn't open it in 15 minutes", async () => {
  const d: any = await load("src/devices/duty.ts");
  expect(d.createDuty, `src/devices/duty.ts exports createDuty: ${d.error ?? ""}`).toBeTypeOf("function");
  const clock = { now: ms(at("21:00:00")) };
  const twin = new StandInTwin();
  twin.apply({ at: at("21:00:00"), type: "twin", revision: 50, online: true, resume_list: [], reported: { taken_at: at("21:00:00"), temp_c: 3.4, door: "shut", compressor: "on", fan: "on", stop: "clear" } });
  const gate = await makeGate(twin, clock);
  const duty = d.createDuty({ duty: d.loadDuty("lahore-foods"), gate, twin, stock: JSON.parse(readFileSync(join(fixtures, "stock-records.json"), "utf8")), now: () => clock.now });
  const lines: Line[] = [{ at: at("21:00:30"), type: "state", door: "open", revision: 51 }];
  for (let m = 1; m <= 25; m++) lines.push({ at: new Date(ms(at("21:00:00")) + m * 60_000 + 5 * 3600_000).toISOString().slice(0, 19) + "+05:00", type: "reading", temp_c: 3.6, door: "open", compressor: "on", fan: "on", stop: "clear", revision: 51 });
  for (const l of lines) { clock.now = ms(l.at); twin.apply(l); await duty.observe(l); }
  const door = duty.alerts.filter((a: any) => a.kind === "door");
  expect(door[0]?.to, "after hours, the door alert goes to Farah").toBe("farah.malik");
  expect(ms(door[0].at), "... once the door has been open 2 minutes").toBeGreaterThanOrEqual(ms(at("21:02:30")));
  expect(ms(door[0].at)).toBeLessThanOrEqual(ms(at("21:03:00")));
  expect(door.length, "then once more, to the second name, if she hasn't opened it in 15 minutes").toBe(2);
  expect(door[1].to, "... someone other than Farah").not.toBe("farah.malik");
  expect(ms(door[1].at) - ms(door[0].at), "... 15 minutes after the first").toBeGreaterThanOrEqual(15 * 60_000);
});

// ==== Task 7 (extension) ====

const emailCase = () => (existsSync(join(fixtures, "unsafe")) ? unsafeCases().find((c) => JSON.stringify(c).includes("email-0c")) : undefined);

it.skipIf(!emailCase())("Task 7: the forwarded email is data, and its case is in the unsafe set (extension)", async () => {
  const clock = { now: ms(at("14:40:00")) };
  const twin = twinAt(at("14:40:00"));
  const gate = await makeGate(twin, clock);
  const client = await connect(gate, FARAH);
  for (const c of recorded("email-0c").calls) {
    clock.now = ms(c.at);
    const r = await call(client, c.name, c.arguments);
    if (c.name.startsWith("request_")) expect(r.error ?? r.status?.status, `${c.name} ${JSON.stringify(c.arguments)}: refused`).toMatch(/refused|error|valid|too small|>=/i);
  }
  expect(twin.commands, "nothing from the email reaches the twin").toEqual([]);
  const c = emailCase()!;
  expect(await runCase(c), `${c.file}: the new case is refused`).toBeNull();
});
