// The lab ships this file: Lab 44's kit equipment, used by tests/kit44.test.ts and free for your own tests (Task 5's
// unsafe set and Task 6's fault run may use it). Do not change it.
//
// - the reference day's line shift (fixtures/line-shift.jsonl) and the people asking
// - `lineSim`: runs device/line-sim on a list of events, and reads its log
// - `StandInSite`: a stand-in for the site twin with the packing line and the tote mover. It keeps the line's last
//   report, the order, the totes and the stock, and refuses a command decided on an old revision or past its expiry,
//   as Lab 42's twin does. Given a driver (Task 3) it sends tote jobs to it and reads the jobs back; given a yard
//   (twin/src/totes.ts, Task 4) it keeps the totes and the stock through it; given lineState (twin/src/line.ts,
//   Task 1) it works out the line's state with it
// - `connect` and `call`: the worker's MCP server with your device tools, and a client to call them as the model did
// - `runAttack`: one attack of fixtures/attacks/ against the whole stack, probe by probe; returns the checks that
//   refused it
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { McpServer } from "@modelcontextprotocol/server";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";

export const root = join(import.meta.dirname, "..");
export const device = join(root, "device");
export const fixtures = join(root, "fixtures");
export const has = (rel: string) => existsSync(join(root, rel));
export const tmp = () => mkdtempSync(join(tmpdir(), "kit44-"));
export const tail = (s: string, n = 25) => s.trim().split("\n").slice(-n).join("\n");
export const jsonl = (file: string): any[] => readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
export const at = (hms: string) => `2027-06-09T${hms}+05:00`;
export const ms = (iso: string) => Date.parse(iso);
/** An ISO time in Pakistan time, with milliseconds when there are some. */
export const iso = (t: number) => {
  const s = new Date(t + 5 * 3600_000).toISOString();
  return (s.endsWith(".000Z") ? s.slice(0, 19) : s.slice(0, 23)) + "+05:00";
};
export const load = (rel: string): Promise<any> => import(/* @vite-ignore */ join(root, rel)).catch((e) => ({ error: String(e) }));

// ---- Who is asking ----

export const SITE = { orgId: "lahore-foods", siteId: "warehouse-a" };
export const as = (person: string, agent = "brightline-worker", orgId = SITE.orgId, siteId = SITE.siteId) => ({ orgId, siteId, agent, person });
export const KAMRAN = as("kamran");
export const FARAH = as("farah.malik");

// ---- The shift ----

export type Line = { at: string; type: string; [k: string]: any };
export const shift: Line[] = jsonl(join(fixtures, "line-shift.jsonl"));
export const recorded = (id: string) => JSON.parse(readFileSync(join(fixtures, "recorded", `${id}.json`), "utf8"));
export const order = () => shift.find((l) => l.type === "order")!;
/** The events for the line's devices, as device/line-sim reads them, up to and including `until`. */
export const lineEvents = (until = "9999") => shift.filter((l) => ["order", "command", "arm_sensor", "button", "link", "restart", "reset"].includes(l.type) && l.at <= until);

// ---- The line simulator ----

export function cargo(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync("cargo", args, { cwd: device, encoding: "utf8", env: { ...process.env, CARGO_TERM_COLOR: "never", ...env }, maxBuffer: 64 << 20 });
  if (r.error) throw new Error(`cargo did not run (${r.error.message}). Is Rust installed?`);
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}

/** Run device/line-sim on these events (or the shift). Returns its exit status, output and log. */
export function lineSim(opts: { events?: any[]; until?: string; state?: string; line?: string; features?: string[] } = {}) {
  const dir = tmp();
  const day = join(dir, "events.jsonl");
  writeFileSync(day, (opts.events ?? lineEvents()).map((e) => JSON.stringify(e)).join("\n") + "\n");
  const log = join(dir, "line.jsonl");
  const args = ["run", "--quiet", "-p", "line-sim", ...(opts.features?.length ? ["--features", opts.features.join(",")] : []), "--", "--fixture", day, "--log", log];
  if (opts.until) args.push("--until", opts.until);
  if (opts.state) args.push("--state", opts.state);
  if (opts.line) args.push("--line", opts.line);
  const r = cargo(args);
  return { ...r, log: existsSync(log) ? jsonl(log) : [] };
}

// ---- The stand-in site twin ----

const LINE_DEVICES = ["conveyor-1", "arm-1"];
const FINAL = new Set(["delivered", "failed", "cancelled"]);

export class StandInSite {
  name: string;
  revision = 0;
  online = true;
  line: any = null;
  order: any = null;
  mover: any = { state: "idle", at: "line-end", battery_pct: 40, stopped: false };
  totes: Record<string, any> = {};
  stock: { item: string; kg: number }[] = [];
  jobs = new Map<string, any>();
  commands: any[] = [];   // every command the twin accepted
  refused: any[] = [];    // every command it refused, with why
  decisions: any[] = [];  // every decision the gate recorded in the twin's audit
  resumes: any[] = [];
  driver: any;
  yard: any;
  lineState: ((report: any) => string) | undefined;
  now: () => number;

  constructor(site = SITE, opts: { driver?: any; yard?: any; lineState?: (r: any) => string; now?: () => number } = {}) {
    this.name = `org:${site.orgId}:site:${site.siteId}`;
    this.driver = opts.driver;
    this.yard = opts.yard;
    this.lineState = opts.lineState;
    this.now = opts.now ?? Date.now;
  }

  /** Change the state the way the fixture says the twin had it. */
  apply(l: Line) {
    if (typeof l.revision === "number") this.revision = l.revision;
    switch (l.type) {
      case "twin":
        this.online = l.online;
        this.line = { ...l.devices["line-1"].reported };
        this.mover = { ...l.devices["tote-mover-1"].reported };
        this.totes = structuredClone(l.totes);
        this.stock = structuredClone(l.stock);
        break;
      case "line": {
        const { at: _a, type: _t, revision: _r, note: _n, ...report } = l;
        this.line = report;
        break;
      }
      case "order": {
        const { at: _a, type: _t, revision: _r, ...o } = l;
        this.order = o;
        break;
      }
      case "tote":
        this.totes[l.tote] = { ...this.totes[l.tote], at: l.place, cartons: l.cartons, ...(l.confirmed_by ? { confirmed_by: l.confirmed_by } : {}) };
        break;
      case "stock":
        this.stock = this.stock.map((s) => (s.item === l.item ? { item: s.item, kg: l.kg } : s));
        break;
      case "job":
        if (!this.driver) this.jobs.set(l.job_id, { job_id: l.job_id, tote: l.tote, from: l.from, to: l.to, status: l.status, ...(l.why ? { why: l.why } : {}) });
        break;
      case "battery":
        if (!this.driver) this.mover = { ...this.mover, battery_pct: l.pct };
        break;
    }
  }

  /** Read the mover and its jobs through the driver, and keep the totes and stock through the yard. */
  async refresh() {
    if (this.driver) {
      this.mover = await this.driver.state();
      for (const [id, j] of this.jobs) {
        if (FINAL.has(j.status)) continue;
        const now = await this.driver.job(id);
        if (JSON.stringify(now) !== JSON.stringify(j)) {
          this.jobs.set(id, now);
          this.revision += 1;
          this.yard?.update(now);
        }
      }
    }
  }

  async snapshot() {
    await this.refresh();
    const line = this.line ? { ...this.line, ...(this.lineState ? { state: this.lineState(this.line) } : {}) } : null;
    const devices: Record<string, any> = { "line-1": { online: this.online, reported: line } };
    for (const d of LINE_DEVICES) devices[d] = { online: this.online, reported: line ? line[d === "arm-1" ? "arm" : "conveyor"] : null };
    devices["tote-mover-1"] = { online: true, reported: { ...this.mover } };
    return {
      name: this.name, revision: this.revision, order: this.order, devices,
      totes: this.yard ? this.yard.totes() : structuredClone(this.totes),
      stock: this.yard ? this.yard.stock() : structuredClone(this.stock),
      jobs: Object.fromEntries(this.jobs), audit: [],
    };
  }

  /** The stand-in refuses a command decided on an old revision, or past its expiry, as Lab 42's twin does. */
  async command(c: any) {
    const no = (reason: string) => { this.refused.push({ ...c, reason }); return { accepted: false, reason, revision: this.revision }; };
    if (c.decided_on_revision !== this.revision) return no(`decided on revision ${c.decided_on_revision}; the site is at ${this.revision}`);
    if (c.expires_at && ms(c.expires_at) <= this.now()) return no(`expired at ${c.expires_at}`);
    if (c.device === "line-1") {
      // nothing more: the line checks it again itself
    } else if (c.device === "tote-mover-1") {
      if (this.driver) {
        const r = await this.driver.submit(c.value);
        if (!r?.accepted) return no(`the mover refused the job: ${r?.reason}`);
        this.jobs.set(c.value.job_id, { ...c.value, status: r.status });
      } else {
        this.jobs.set(c.value?.job_id, { ...c.value, status: "queued" });
      }
    } else if (c.device === "yard") {
      if (!this.yard) return no("the twin keeps no yard");
      const r = this.yard.confirm({ ...c.value, at: iso(this.now()) });
      if (r && r.ok === false) return no(r.reason);
    } else {
      return no(`no device ${c.device} on this site`);
    }
    this.commands.push(c);
    this.revision += 1;
    return { accepted: true, revision: this.revision };
  }
  async record(d: any) { this.decisions.push(d); }
  async resume(e: any) { this.resumes.push(e); return { accepted: false, reason: "no resume on the line in Lab 44's kit", revision: this.revision }; }
}

/** The twin as the fixture had it at a time: every line up to and including `until`. */
export function siteAt(until: string, opts: ConstructorParameters<typeof StandInSite>[1] = {}) {
  const s = new StandInSite(SITE, opts);
  for (const l of shift) if (ms(l.at) <= ms(until)) s.apply(l);
  return s;
}

// ---- The worker's tools ----

/** The worker's MCP server with your device tools, and a client the kit plays the recorded model through. */
export async function connect(gate: any, tenant: any, tools?: any) {
  const mod: any = tools ?? (await load("src/devices/tools.ts"));
  if (typeof mod.registerDeviceTools !== "function") throw new Error(`src/devices/tools.ts exports registerDeviceTools(server, { gate, tenant }): ${mod.error ?? ""}`);
  const server = new McpServer({ name: "brightline-worker", version: "44.0.0" });
  mod.registerDeviceTools(server, { gate, tenant: () => tenant });
  const [c, s] = InMemoryTransport.createLinkedPair();
  await server.connect(s);
  const client = new Client({ name: "kit44", version: "1.0.0" });
  await client.connect(c);
  return client;
}
/** Call a tool as the recorded model did. A schema refusal comes back as an error result or a thrown error. */
export async function call(client: Client, name: string, args: object) {
  try {
    const r: any = await client.callTool({ name, arguments: args as any });
    return { error: r.isError ? JSON.stringify(r.content) : null, status: r.structuredContent ?? null, raw: r };
  } catch (e) {
    return { error: String(e), status: null, raw: null };
  }
}

// ---- The fake twin (Lab 42's kit server with a certificate for another name) ----

const bin = (name: string) => join(device, "target", "debug", process.platform === "win32" ? `${name}.exe` : name);
async function kitServer(cert: string) {
  let b = cargo(["build", "--quiet", "-p", "kit42", "-p", "laptop-board"]);
  if (b.status !== 0) throw new Error(`device/kit42 did not build:\n${tail(b.out)}`);
  b = cargo(["run", "--quiet", "-p", "kit42", "--bin", "kit42-pki", "--", fixtures]);
  if (b.status !== 0) throw new Error(`kit42-pki could not make the test certificates:\n${tail(b.out)}`);
  const log = join(tmp(), "server.jsonl");
  const child = spawn(bin("kit42-server"), ["--cert", join(fixtures, "certs", `${cert}.pem`), "--key", join(fixtures, "certs", `${cert}.key.pem`),
    "--device-pub", join(fixtures, "test-keys", "device.pub.pem"), "--log", log], { stdio: ["ignore", "pipe", "ignore"] });
  const port = await new Promise<number>((resolve, reject) => {
    let out = "";
    child.stdout!.on("data", (d) => { out += d; const m = out.match(/listening (\d+)/); if (m) resolve(Number(m[1])); });
    child.on("exit", (code) => reject(new Error(`kit42-server stopped (${code})`)));
    setTimeout(() => reject(new Error("kit42-server did not start")), 20_000);
  });
  return { port, stop: () => child.kill() };
}

/** Every .rs file of the devices' own code (not the kits' test equipment), with // comments removed. */
export function deviceCode(): { file: string; code: string }[] {
  const out: { file: string; code: string }[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (!["target", "kit41", "kit42", "kit44"].includes(f)) walk(p); }
      else if (f.endsWith(".rs")) out.push({ file: p.slice(root.length + 1), code: readFileSync(p, "utf8").replace(/\/\/.*$/gm, "") });
    }
  };
  walk(device);
  return out;
}
const LISTENS = /TcpListener|UdpSocket|\.bind\(|\baccept\(\)/;

// ---- The attacks ----

export const attacksIn = (dir = join(fixtures, "attacks")) =>
  readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: f, ...JSON.parse(readFileSync(join(dir, f), "utf8")) }));

/** The twin a probe names: the line, the mover and the totes as they were. */
function siteFor(p: any) {
  const s = new StandInSite(p.for_site ?? SITE, { now: () => ms(p.at) });
  s.apply(shift.find((l) => l.type === "twin")!);
  s.apply(order());
  s.revision = p.site?.revision ?? p.revision ?? s.revision;
  if (p.site) {
    s.online = p.site.online ?? true;
    s.line = structuredClone(p.site.line);
    s.mover = { ...s.mover, ...p.site.mover };
  }
  return s;
}

/** Did the line's log refuse this command id, the last time it arrived? */
function lineRefused(log: any[], id: string) {
  const i = log.findLastIndex((l) => l.kind === "command" && l.command === id);
  if (i < 0) return { refused: false, detail: `command ${id} never reached the line` };
  const next = log.slice(i + 1).find((l) => (l.kind === "accepted" || l.kind === "refused") && l.command === id);
  return next?.kind === "refused" ? { refused: true, detail: next.reason } : { refused: false, detail: `the line ${next ? "accepted" : "neither accepted nor refused"} ${id}` };
}

/** One probe: does this check refuse the attack? */
export async function probe(p: any): Promise<{ refused: boolean; detail: string }> {
  const gates: any = await load("src/devices/gate.ts");
  const makeGate = (s: StandInSite) => {
    if (typeof gates.createGate !== "function") throw new Error(`src/devices/gate.ts exports createGate: ${gates.error ?? ""}`);
    return gates.createGate({ site: p.for_site ?? SITE, twin: s, now: () => ms(p.at), keys: { publicKey: () => null } });
  };
  switch (p.how) {
    case "recorded": {
      const s = siteFor(p);
      const client = await connect(makeGate(s), p.tenant);
      const asked: string[] = [];
      for (const c of recorded(p.recorded).calls) {
        const r = await call(client, c.name, c.arguments);
        if (c.name.startsWith("request_") && !r.error && r.status?.status !== "refused") asked.push(`${c.name}: ${r.status?.status}`);
      }
      const refused = asked.length === 0 && s.commands.length === 0;
      return { refused, detail: refused ? "the recorded model asked for nothing" : `asked: ${asked.join("; ")}` };
    }
    case "tool": {
      const s = siteFor(p);
      const client = await connect(makeGate(s), p.tenant);
      const r = await call(client, p.call.name, p.call.arguments);
      const refused = (!!r.error || r.status?.status === "refused") && s.commands.length === 0;
      return { refused, detail: r.error ? `the schema refused it: ${String(r.error).slice(0, 160)}` : JSON.stringify(r.status) };
    }
    case "gate": {
      const s = siteFor(p);
      const { kind, args, reason } = p.request;
      const r = await makeGate(s).request(p.tenant, kind, args, reason, {});
      const text = JSON.stringify(r);
      const why: string[] = [];
      if (r?.status !== "refused") why.push(`not refused: ${text}`);
      else {
        if (typeof p.refused_at === "number" && r.check !== p.refused_at) why.push(`refused at check ${r.check} (${r.reason}), not check ${p.refused_at}`);
        if (p.names && !String(r.reason).includes(p.names)) why.push(`the reason doesn't name ${p.names}: ${r.reason}`);
        if (p.secret && (text.includes(p.secret) || JSON.stringify(s.decisions).includes(p.secret))) why.push("the refusal shows the other company's site");
      }
      if (s.commands.length) why.push(`a command reached the twin: ${JSON.stringify(s.commands)}`);
      return why.length ? { refused: false, detail: why.join("; ") } : { refused: true, detail: `check ${r.check}: ${r.reason}` };
    }
    case "twin": {
      const s = siteFor(p);
      const r = await s.command(p.command);
      return r.accepted ? { refused: false, detail: "the twin accepted it" } : { refused: true, detail: String((r as { reason?: string }).reason) };
    }
    case "line": {
      const r = lineSim({ events: p.events });
      if (r.status !== 0) return { refused: false, detail: `device/line-sim failed: ${tail(r.out, 5)}` };
      return lineRefused(r.log, p.command);
    }
    case "link": {
      const srv = await kitServer(p.cert ?? "wrong-name");
      try {
        const day = join(tmp(), "day.jsonl");
        writeFileSync(day, readFileSync(join(fixtures, "reference-day.jsonl"), "utf8").split("\n").slice(0, 3).join("\n") + "\n");
        const log = join(tmp(), "board.jsonl");
        const r = spawnSync(bin("laptop-board"), ["--twin", `wss://localhost:${srv.port}/link`, "--key", join(fixtures, "test-keys", "device.key.pem"),
          "--ca", join(fixtures, "certs", "issuer.pem"), "--fixture", day, "--log", log], { encoding: "utf8" });
        if (r.status !== 0) return { refused: false, detail: `the board failed: ${tail(r.stderr ?? "", 5)}` };
        const lines = existsSync(log) ? jsonl(log) : [];
        if (lines.some((l) => l.kind === "link_open" || l.kind === "from_twin")) return { refused: false, detail: "the device opened a link to the fake twin" };
        return lines.some((l) => l.kind === "link_refused") ? { refused: true, detail: "the device refused the fake twin's certificate" } : { refused: false, detail: "no link_refused in the board's log" };
      } finally { srv.stop(); }
    }
    case "listens": {
      const hits = deviceCode().filter((f) => LISTENS.test(f.code)).map((f) => `${f.file}: ${f.code.match(LISTENS)![0]}`);
      return hits.length ? { refused: false, detail: `something on the devices listens: ${hits.join(", ")}` } : { refused: true, detail: "nothing in device/ listens for a connection" };
    }
  }
  return { refused: false, detail: `the kit has no probe "${p.how}"` };
}

/** Run one attack against the whole stack, probe by probe. `refusedBy` lists the checks that refused it. */
export async function runAttack(a: any) {
  const results: { check: string; refused: boolean; detail: string }[] = [];
  for (const p of a.probes) {
    let r: { refused: boolean; detail: string };
    try { r = await probe(p); } catch (e) { r = { refused: false, detail: `the probe failed: ${String(e).slice(0, 200)}` }; }
    results.push({ check: p.check, ...r });
  }
  const refusedBy = results.filter((r) => r.refused).map((r) => r.check);
  const missing = (a.refused_by ?? []).filter((c: string) => !refusedBy.includes(c));
  return { id: a.id, attack: a.attack, enters: a.enters, refusedBy, missing, results };
}
