// The lab ships this test. It runs in Node on your laptop (the "device" project in vitest.config.ts), not in the Worker:
// it drives cargo in device/ and reads and writes files, as a computer beside a machine does. Each part fails until its
// task is built. Task 2 and the twin's side of Task 3 are in tests/kit42-twin.test.ts, in the twin's own runtime.
// Task 7, the extension, is skipped unless TWIN_URL names your deployed twin.
//
// Tasks 1 and 3 (the device's side) run the laptop board against the kit's own server, device/kit42 (kit42-server):
// a stand-in twin with a certificate the kit chooses. The certificates and the device's test key are made on your
// laptop by kit42-pki the first time this runs (npm run pki), in fixtures/certs/ and fixtures/test-keys/.
import { it, expect } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, mkdtempSync, statSync, writeFileSync, cpSync, rmSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "yaml";

const root = join(import.meta.dirname, "..");
const device = join(root, "device");
const fixtures = join(root, "fixtures");
const has = (rel: string) => existsSync(join(root, rel));
const tmp = () => mkdtempSync(join(tmpdir(), "kit42-"));
const tail = (s: string, n = 25) => s.trim().split("\n").slice(-n).join("\n");
const lines = (file: string): any[] => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
// The standard's name, built so that this file never contains it (Task 5's check looks for it in every file but the adapter's).
const STANDARD = ["Model", "Hardware", "Standard"].join(" ");

function cargo(args: string[]) {
  const r = spawnSync("cargo", args, { cwd: device, encoding: "utf8", env: { ...process.env, CARGO_TERM_COLOR: "never" }, maxBuffer: 64 << 20 });
  if (r.error) throw new Error(`cargo did not run (${r.error.message}). Is Rust installed? Task 0 checks it.`);
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}

// ---- The kit's equipment ----

let equipment = false;
function kit() {
  if (equipment) return;
  const b = cargo(["build", "--quiet", "-p", "kit42"]);
  expect(b.status, `the kit's own crate, device/kit42, did not build:\n${tail(b.out)}`).toBe(0);
  const p = cargo(["run", "--quiet", "-p", "kit42", "--bin", "kit42-pki", "--", fixtures]);
  expect(p.status, `kit42-pki could not make the test certificates:\n${tail(p.out)}`).toBe(0);
  equipment = true;
}
const bin = (name: string) => join(device, "target", "debug", process.platform === "win32" ? `${name}.exe` : name);

/** Start the kit's server with one of its certificates. Returns its port, its log and a stop(). */
async function server(cert: "twin" | "wrong-name" | "stranger") {
  kit();
  const log = join(tmp(), "server.jsonl");
  const child = spawn(bin("kit42-server"), ["--cert", join(fixtures, "certs", `${cert}.pem`), "--key", join(fixtures, "certs", `${cert}.key.pem`),
    "--device-pub", join(fixtures, "test-keys", "device.pub.pem"), "--log", log], { stdio: ["ignore", "pipe", "inherit"] });
  const port = await new Promise<number>((resolve, reject) => {
    let out = "";
    child.stdout!.on("data", (d) => { out += d; const m = out.match(/listening (\d+)/); if (m) resolve(Number(m[1])); });
    child.on("exit", (c) => reject(new Error(`kit42-server stopped (${c})`)));
    setTimeout(() => reject(new Error("kit42-server did not start")), 20_000);
  });
  return { port, log: () => lines(log), stop: () => child.kill() };
}

/** Run the laptop board. Returns its exit status, output and log lines. */
function board(args: string[]) {
  expect(has("device/laptop-board/Cargo.toml"), "device/laptop-board not found: it is Lab 41's").toBe(true);
  const log = join(tmp(), "board.jsonl");
  const r = cargo(["run", "--quiet", "-p", "laptop-board", "--", ...args, "--log", log]);
  return { ...r, log: lines(log) };
}
const linked = (port: number, fixture: string) =>
  ["--twin", `wss://localhost:${port}/link`, "--key", join(fixtures, "test-keys", "device.key.pem"), "--ca", join(fixtures, "certs", "issuer.pem"), "--fixture", fixture];

function fixture(text: string) {
  const f = join(tmp(), "fixture.jsonl");
  writeFileSync(f, text);
  return f;
}
const morning = () => fixture(readFileSync(join(fixtures, "reference-day.jsonl"), "utf8").split("\n").slice(0, 6).join("\n") + "\n"); // 07:30 to 07:35

// ---- The envelope of 42.1: the kit's own check, applied to every message the device sends ----

const IDENTITY = /^(device|device_id|site|site_id|company|company_id|org|org_id|tenant|tenant_id)$/i;
const PING = '{"type":"ping"}';
function identityKeys(v: unknown, path = ""): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => identityKeys(x, `${path}[${i}]`));
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => [...(IDENTITY.test(k) ? [`${path}${k}`] : []), ...identityKeys(x, `${path}${k}.`)]);
  return [];
}
function envelopeProblem(raw: string): string | null {
  let m: any;
  try { m = JSON.parse(raw); } catch { return "not JSON"; }
  const keys = Object.keys(m ?? {}).sort().join(",");
  if (keys !== "body,mono_ms,seq,taken_at,type") return `keys are ${keys}, not type, seq, taken_at, mono_ms and body`;
  if (typeof m.type !== "string") return "type is not a string";
  if (!Number.isInteger(m.seq) || m.seq < 1) return "seq is not a positive whole number";
  if (typeof m.taken_at !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/.test(m.taken_at)) return "taken_at is not a time with its offset";
  if (!Number.isInteger(m.mono_ms) || m.mono_ms < 0) return "mono_ms is not a whole number of milliseconds";
  if (!m.body || typeof m.body !== "object" || Array.isArray(m.body)) return "body is not an object";
  const who = identityKeys(m.body);
  if (who.length) return `an identity field in the body (${who.join(", ")}): the twin knows who is talking from the key`;
  if (m.type === "backlog") {
    if (!Array.isArray(m.body.readings)) return "a backlog without readings";
    for (const r of m.body.readings) { const p = envelopeProblem(JSON.stringify(r)); if (p) return `a reading in the backlog: ${p}`; }
  }
  return null;
}
/** Every message the device sent, in order, per connection, with the pings left out. */
function sent(log: any[]) {
  return log.filter((l) => l.event === "message").map((l) => ({ conn: l.conn, raw: l.raw, m: JSON.parse(l.raw) }));
}
function allSeqs(msgs: { m: any }[]) {
  return msgs.flatMap(({ m }) => [m.seq, ...(m.type === "backlog" ? m.body.readings.map((r: any) => r.seq) : [])]);
}
function contiguous(seqs: number[]) {
  const s = [...seqs].sort((a, b) => a - b);
  return new Set(s).size === s.length && s.every((x, i) => i === 0 || x === s[i - 1] + 1);
}

it("Task 1: one link, signed in with the device's key, every message in the envelope", async () => {
  expect(envelopeProblem(JSON.stringify({ type: "reading", seq: 7, taken_at: "2027-06-09T07:30:00+05:00", mono_ms: 26940512, body: { temp_c: 3.4, device: "lahore-cold-room-1" } })),
    "the kit's envelope check refuses a body that says which device it is").toMatch(/identity/);
  const s = await server("twin");
  try {
    const r = board(linked(s.port, morning()));
    expect(r.status, `the board failed:\n${tail(r.out)}`).toBe(0);
    const log = s.log();
    expect(log.filter((l) => l.event === "connection").length, "one link for the whole run").toBe(1);
    expect(log.find((l) => l.event === "upgrade")?.path, "the WebSocket is opened at /link").toMatch(/^\/link\b/);
    expect(log.some((l) => l.event === "verified"), `the device signed the server's fresh random value with its key: ${JSON.stringify(log.slice(0, 6))}`).toBe(true);
    expect(r.log.filter((l) => l.kind === "link_open").length, "the board logs the link opening once").toBe(1);
    const msgs = sent(log);
    expect(msgs[0]?.m.type, "the first message is the device's hello").toBe("hello");
    for (const { raw } of msgs) expect(envelopeProblem(raw), raw).toBeNull();
    const readings = msgs.filter(({ m }) => m.type === "reading").map(({ m }) => m);
    expect(readings.map((m) => m.taken_at), "each reading carries the time it was taken").toEqual(
      ["07:30", "07:31", "07:32", "07:33", "07:34", "07:35"].map((t) => `2027-06-09T${t}:00+05:00`));
    expect(readings[0].body.temp_c, "the morning reading: 3.4 °C").toBe(3.4);
    expect(readings.every((m, i) => i === 0 || m.mono_ms - readings[i - 1].mono_ms === 60_000), "mono_ms rises 60,000 a minute").toBe(true);
    expect(contiguous(allSeqs(msgs)), `seq rises by one for every message: ${allSeqs(msgs)}`).toBe(true);
    expect(log.some((l) => l.event === "ping"), "the device sends its ping to keep the link alive").toBe(true);
  } finally { s.stop(); }
});

it("Task 1: a server with the wrong certificate is refused, and the rules keep running", async () => {
  const day = readFileSync(join(fixtures, "gap.jsonl"), "utf8");
  const readings = day.split("\n").filter((l) => l.includes('"reading"')).length;
  for (const [cert, why] of [["wrong-name", /not-the-twin\.test/], ["stranger", /issuer/i]] as const) {
    const s = await server(cert);
    try {
      const r = board(linked(s.port, fixture(day)));
      expect(r.status, `the board failed against the ${cert} server:\n${tail(r.out)}`).toBe(0);
      const refused = r.log.filter((l) => l.kind === "link_refused");
      expect(refused.length, `the ${cert} server: the board logs a refusal`).toBeGreaterThan(0);
      expect(refused[0].reason, `the ${cert} server: the refusal says why, naming the certificate's host or issuer`).toMatch(why);
      expect(r.log.filter((l) => l.kind === "link_open"), `the ${cert} server: no link opens`).toEqual([]);
      expect(s.log().filter((l) => l.event === "upgrade"), `the ${cert} server: nothing reached it past TLS`).toEqual([]);
      expect(r.log.filter((l) => l.kind === "reading").length, "the rules kept running: every reading is logged").toBe(readings);
    } finally { s.stop(); }
  }
});

it("Task 3: the device keeps its readings through the gap and sends them oldest first", async () => {
  const s = await server("twin");
  try {
    const r = board(linked(s.port, join(fixtures, "gap.jsonl")));
    expect(r.status, `the board failed on the gap:\n${tail(r.out)}`).toBe(0);
    expect(r.log.filter((l) => l.kind === "link_open").map((l) => l.at), "the link opens at the start and again when the router is back").toEqual(["13:55:00", "14:10:22"]);
    const log = s.log();
    expect(log.filter((l) => l.event === "verified").length, "each link is signed in again").toBe(2);
    const msgs = sent(log);
    for (const { raw } of msgs) expect(envelopeProblem(raw), raw).toBeNull();
    const second = msgs.filter((x) => x.conn === Math.max(...msgs.map((y) => y.conn)));
    expect(second[0]?.m.type, "the second link starts with the hello").toBe("hello");
    expect(second[1]?.m.type, "then the backlog: what the device kept while the link was down").toBe("backlog");
    const kept = second[1].m.body.readings;
    expect(kept.slice(0, 10).map((x: any) => x.taken_at.slice(11, 19)), "the ten readings from 14:00 to 14:09, oldest first, each with its own time")
      .toEqual(["14:00", "14:01", "14:02", "14:03", "14:04", "14:05", "14:06", "14:07", "14:08", "14:09"].map((t) => `${t}:00`));
    expect(kept[0], "14:00:00 keeps its own monotonic time").toMatchObject({ type: "reading", mono_ms: 50_340_512, body: { temp_c: 3.6 } });
    expect(kept[9], "14:09:00").toMatchObject({ mono_ms: 50_880_512, body: { temp_c: 4.4 } });
    const every = msgs.flatMap(({ m }) => (m.type === "reading" ? [m] : m.type === "backlog" ? m.body.readings : []));
    expect(every.length, "every reading of the gap fixture, sent once").toBe(21);
    expect(new Set(every.map((m: any) => m.taken_at)).size, "no reading sent twice").toBe(21);
    expect(contiguous(allSeqs(msgs)), "seq rises by one for every message, the kept ones included").toBe(true);
    expect(r.log.filter((l) => l.kind === "reading").length, "the rules ran through the gap").toBe(21);
  } finally { s.stop(); }
});

it("Task 4: one reference file, read by the twin and by the device", async () => {
  const ref = join(device, "cold-room.reference.yaml");
  expect(existsSync(ref), "device/cold-room.reference.yaml not found: Task 4 writes it").toBe(true);
  const text = readFileSync(ref, "utf8");
  const doc = parse(text);
  for (const k of ["device", "kind", "measures", "adjustable", "limits", "safe_state", "stop_state"]) expect(doc, `the reference file has ${k}`).toHaveProperty(k);
  const limits = Object.assign({}, ...doc.limits);
  expect(limits, "the chapter's limits").toMatchObject({ compressor_off_only_at_or_below_c: 5.0, compressor_full_above_c: 5.0, compressor_release_below_c: 4.0, door_alarm_after_s: 120 });
  expect(doc.adjustable.setpoint_c, "setpoint 2.0 to 5.0 °C").toMatchObject({ min: 2.0, max: 5.0 });
  // Generated from device/cold-room.yaml: generate it again, and it is the same file.
  expect(has("scripts/cold-room-reference.mjs"), "scripts/cold-room-reference.mjs not found: it generates the reference file").toBe(true);
  const again = join(tmp(), "again.yaml");
  const g = spawnSync(process.execPath, [join(root, "scripts", "cold-room-reference.mjs"), "--out", again], { cwd: root, encoding: "utf8" });
  expect(g.status, `the generator failed:\n${g.stderr}`).toBe(0);
  expect(readFileSync(again, "utf8"), "the reference file is what the generator makes from device/cold-room.yaml: generate it again").toBe(text);
  // Change one limit in a copy: the twin's refusal and the device's refusal both change.
  const line = /compressor_off_only_at_or_below_c:\s*5\.0\b/;
  expect(text, "the compressor-off limit is written as compressor_off_only_at_or_below_c: 5.0").toMatch(line);
  const changed = join(tmp(), "cold-room.reference.yaml");
  writeFileSync(changed, text.replace(line, "compressor_off_only_at_or_below_c: 4.5"));
  const day = fixture([
    { at: "2027-06-09T10:00:00+05:00", type: "reading", celsius: 4.7 },
    { at: "2027-06-09T10:00:30+05:00", type: "command", id: "kit-off-at-4-7", actuator: "compressor", value: "off", from: "kit" },
    { at: "2027-06-09T10:01:00+05:00", type: "reading", celsius: 4.7 },
  ].map((e) => JSON.stringify(e)).join("\n") + "\n");
  const verdict = (reference: string) => {
    const r = board(["--no-network", "--reference", reference, "--fixture", day]);
    expect(r.status, `the board failed with ${reference}:\n${tail(r.out)}`).toBe(0);
    return r.log.find((l) => l.kind === "refused" && l.command === "kit-off-at-4-7")?.reason ?? null;
  };
  expect(verdict(ref), "the device, at 4.7 °C with the reference file as it is: compressor off is allowed").toBeNull();
  expect(verdict(changed), "the device, with the limit at 4.5 °C in the copy: refused, quoting 4.5").toMatch(/4\.5/);
  const twin = await import(/* @vite-ignore */ join(root, "twin", "src", "limits.ts")).catch((e) => ({ error: e }));
  expect((twin as any).limitsFromReference, `twin/src/limits.ts exports limitsFromReference(text) and checkLimits(...): ${(twin as any).error ?? ""}`).toBeTypeOf("function");
  const ask = { target: "compressor", value: "off" };
  expect((twin as any).checkLimits((twin as any).limitsFromReference(text), ask, { temp_c: 4.7 }), "the twin, with the reference file as it is: allowed").toBeNull();
  expect((twin as any).checkLimits((twin as any).limitsFromReference(readFileSync(changed, "utf8")), ask, { temp_c: 4.7 }), "the twin, with the copy: refused, quoting 4.5").toMatch(/4\.5/);
  // No limit is written in the twin's code: it reads them all from the reference file.
  const code = walk(join(root, "twin", "src"), /\.ts$/).map((f) => ({ f, c: readFileSync(f, "utf8").replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "") }));
  expect(code.filter(({ c }) => /\b\d+\.\d+\b/.test(c)).map(({ f, c }) => `${f.slice(root.length + 1)}: ${c.match(/\b\d+\.\d+\b/)![0]}`),
    "no temperature (or any decimal) in the twin's code: it reads its limits from the reference file").toEqual([]);
});

function walk(dir: string, re: RegExp): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p, re) : re.test(f) ? [p] : [];
  });
}
const load = (rel: string) => import(/* @vite-ignore */ join(root, rel)).catch((e) => ({ error: String(e) }));

it("Task 5: one adapter, one interface, and only the adapter names the standard", async () => {
  expect(has("src/devices/adapter/index.ts"), "src/devices/adapter/index.ts not found: Task 5 makes it").toBe(true);
  // The top comment says "ready for", with the date the claim was checked, and claims nothing more.
  const top = (readFileSync(join(root, "src/devices/adapter/index.ts"), "utf8").match(/^\s*((\/\/.*\n)+|\/\*[\s\S]*?\*\/)/)?.[0] ?? "");
  expect(top, "the adapter's top comment says it is ready for the standard").toMatch(/ready for/i);
  expect(top, "... and gives the date that was checked").toMatch(/17 December 2026|2026-12-17/);
  expect(top.match(/(?<!\b(?:not|never|nor|no)\s+(?:\w+\s+)?)\b(compliant|built on|certified|conforms?)\b/i)?.[0], "... and claims nothing more").toBeUndefined();
  // The architecture check passes, and fails when another file names the standard.
  const arch = () => spawnSync("bash", [join(root, "scripts", "check-architecture.sh")], { cwd: root, encoding: "utf8" });
  const ok = arch();
  expect(ok.status, `npm run arch fails as the lab stands:\n${ok.stdout}${ok.stderr}`).toBe(0);
  const probe = join(root, "src", "devices", "kit42-probe.ts");
  writeFileSync(probe, `// This driver follows the ${STANDARD}.\nexport {};\n`);
  try {
    const bad = arch();
    expect(bad.status, "the architecture check fails when a file outside the adapter names the standard").not.toBe(0);
    expect(`${bad.stdout}${bad.stderr}`, "... and names the file").toContain("kit42-probe.ts");
  } finally { unlinkSync(probe); }
  // The contract of 42.5, through the interface, for the cold room. The kit stands in for the twin.
  const cold = await load("src/devices/cold-room/index.ts") as any;
  expect(cold.coldRoom, `src/devices/cold-room/index.ts exports coldRoom({ twin, now }): ${cold.error ?? ""}`).toBeTypeOf("function");
  const at = Date.parse("2027-06-09T07:30:00+05:00");
  const commands: any[] = [];
  let online = true;
  const twin = {
    snapshot: async () => ({ revision: 3, devices: { "cold-room-1": { online, reported: { taken_at: "2027-06-09T07:30:00+05:00", temp_c: 3.4, door: "shut", compressor: "on", fan: "on", stop: "clear" } } } }),
    command: async (c: any) => { commands.push(c); return { accepted: true, revision: 4 }; },
  };
  let now = at + 30_000;
  const room = cold.coldRoom({ twin, now: () => now });
  const d = await room.describe();
  expect(d, "describe(): the reference file's device, measures, adjustable and limits").toMatchObject({ device: "cold-room-1", measures: { temp_c: { unit: "°C" } } });
  const r = await room.read();
  expect(r.values.temp_c, "read(): a value with its unit").toMatchObject({ value: 3.4, unit: "°C" });
  expect(Date.parse(r.at), "read(): with the time it was taken").toBe(at);
  expect(await room.write("setpoint_c", 3.5), "write() inside the limits").toMatchObject({ ok: true });
  expect(commands.length, "... is passed on to the twin").toBe(1);
  expect(commands[0], "... as a command decided on the twin's revision, with an expiry ahead").toMatchObject({ target: "setpoint_c", value: 3.5, decided_on_revision: 3 });
  expect(Date.parse(commands[0].expires_at)).toBeGreaterThan(now);
  const out = await room.write("setpoint_c", 6.0);
  expect(out, "write() outside the limits is refused").toMatchObject({ ok: false });
  expect(out.reason, "... quoting the reference file's limit").toMatch(/5\.0/);
  expect(commands.length, "... before it reaches the twin").toBe(1);
  expect(await room.health(), "health(): online").toMatchObject({ online: true });
  now = at + 181_000;
  expect((await room.health()).online, "health(): no reading for more than 180 s is offline, not fine").toBe(false);
  now = at + 30_000; online = false;
  expect((await room.health()).online, "health(): the twin says offline").toBe(false);
  const tests = walk(join(root, "tests", "devices"), /\.test\.ts$/);
  expect(tests.some((f) => /coldRoom/.test(readFileSync(f, "utf8"))), "your contract tests are in tests/devices/ and run the cold room through the interface").toBe(true);
});

it("Task 6: the blast chiller's driver, checked against the manual", async () => {
  const refFile = join(root, "machines", "blast-chiller", "reference.yaml");
  expect(existsSync(refFile), "machines/blast-chiller/reference.yaml not found: Task 6 writes it").toBe(true);
  const doc = parse(readFileSync(refFile, "utf8"));
  const manual = readFileSync(join(root, "machines", "blast-chiller", "MANUAL.md"), "utf8");
  const pages = new Set([...manual.matchAll(/^## Page (\d+)/gm)].map((m) => Number(m[1])));
  expect(Array.isArray(doc.limits) && doc.limits.length > 0, "the reference file lists its limits").toBe(true);
  for (const l of doc.limits) expect(pages.has(Number(l.page)), `every limit cites the manual's page: ${JSON.stringify(l)}`).toBe(true);
  for (const k of ["measures", "adjustable"]) expect(doc, `the reference file has ${k}`).toHaveProperty(k);
  const mod = await load("src/devices/blast-chiller/index.ts") as any;
  expect(mod.blastChiller, `src/devices/blast-chiller/index.ts exports blastChiller({ folder, now }): ${mod.error ?? ""}`).toBeTypeOf("function");
  const folder = join(tmp(), "folder");
  cpSync(join(root, "machines", "blast-chiller", "folder"), folder, { recursive: true });
  const sim = (now: string) => {
    const r = spawnSync(process.execPath, [join(root, "machines", "blast-chiller", "simulator.mjs"), "--once", "--folder", folder, "--now", now], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
  };
  const look = () => readdirSync(folder).sort().map((f) => `${f}:${statSync(join(folder, f)).mtimeMs}:${readFileSync(join(folder, f), "utf8")}`).join("\n");
  const written = Date.parse("2027-06-09T14:30:00+05:00");
  sim("2027-06-09T14:30:00+05:00");
  let now = written + 45_000;
  const chiller = mod.blastChiller({ folder, now: () => now });
  // The manual's limits, not the reference file's: each write just past a limit is refused before the folder is touched.
  for (const [name, value, page] of [["setpoint_c", -36, 7], ["setpoint_c", -40, 7], ["door_release_after_min", 10, 9], ["cycle_minutes", 241, 8]] as const) {
    const before = look();
    const res = await chiller.write(name, value);
    expect(res, `${name} ${value} is past the manual's limit (page ${page}): refused`).toMatchObject({ ok: false });
    expect(typeof res.reason === "string" && res.reason.length > 0, "... with a reason").toBe(true);
    expect(look(), `${name} ${value}: refused before the folder is touched`).toBe(before);
  }
  expect(await chiller.write("setpoint_c", -35), "-35 °C, the manual's lowest setpoint (page 7), is allowed").toMatchObject({ ok: true });
  expect(JSON.parse(readFileSync(join(folder, "settings.json"), "utf8")).setpoint_c, "... and written to settings.json").toBe(-35);
  sim("2027-06-09T14:30:30+05:00");
  expect(JSON.parse(readFileSync(join(folder, "status.json"), "utf8")).alarm, "the simulated controller accepts it").toBeNull();
  // Read, and health: a status file older than two 30-second cycles is offline.
  now = Date.parse("2027-06-09T14:30:30+05:00") + 45_000;
  const r = await chiller.read();
  expect(Date.parse(r.at), "read(): with the time the controller wrote it").toBe(Date.parse("2027-06-09T14:30:30+05:00"));
  expect(r.values.cabinet_c, "read(): the cabinet's temperature with its unit").toMatchObject({ unit: "°C" });
  expect(await chiller.health(), "45 s after the status was written: online").toMatchObject({ online: true });
  now = Date.parse("2027-06-09T14:30:30+05:00") + 61_000;
  expect((await chiller.health()).online, "61 s after: offline, not fine (page 10)").toBe(false);
  rmSync(join(folder, "status.json"));
  expect((await chiller.health()).online, "no status file: offline").toBe(false);
  const tests = walk(join(root, "tests", "devices"), /\.test\.ts$/);
  expect(tests.some((f) => /blastChiller/.test(readFileSync(f, "utf8"))), "your contract tests in tests/devices/ run the chiller through the same interface").toBe(true);
});

it.skipIf(!process.env.TWIN_URL)("Task 7: the gap against your deployed twin (extension)", async () => {
  // TWIN_URL is your deployed twin's link, wss://<name>.<subdomain>.workers.dev/link, with this device enrolled there.
  const r = board(["--twin", process.env.TWIN_URL!, "--key", join(fixtures, "test-keys", "device.key.pem"), "--fixture", join(fixtures, "gap.jsonl")]);
  expect(r.status, tail(r.out)).toBe(0);
  expect(r.log.filter((l) => l.kind === "link_refused"), "the deployed twin's certificate is accepted by the system's list").toEqual([]);
  expect(r.log.filter((l) => l.kind === "link_open").map((l) => l.at)).toEqual(["13:55:00", "14:10:22"]);
});
