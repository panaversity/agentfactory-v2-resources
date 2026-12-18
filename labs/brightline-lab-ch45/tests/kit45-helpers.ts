// The lab ships this file: Lab 45's kit equipment, used by tests/kit45.test.ts and free for your own tests. Do not
// change it.
//
// - Thursday (fixtures/thursday.jsonl) and the site (fixtures/site.yaml)
// - `makeKeys`: every key and password the site needs, made on your laptop in a temporary folder, never in this one
// - `tagSim`: runs device/tag-sim on a window of the day: the tags' broadcasts, each with its code
// - `StandInBroker`: a stand-in for Mosquitto, in memory. It loads the three files your gateway writes (mosquitto.conf,
//   the password file and the ACL file) and enforces them the way Mosquitto does: no anonymous client, a password per
//   user checked against its hash, and topic rules for every publish and every message delivered. It can't speak TLS
//   (it has no socket), so it refuses a configuration with a listener that has no certificate and key
// - `StandInTwin`: a stand-in for the site twin's side of the gateway's link. It checks the gateway's signature on
//   every batch, then each reading on its own: a board's signature with that board's key, a tag's code with that tag's
//   key. It stores each reading once, by device and time, and answers with what it confirmed. It refuses a command
//   while the gateway is offline, and never queues one
// - `runSite`: plays a window of Thursday through the broker, the scanner, the chiller's folder and your gateway, a
//   minute at a time, with the link and any restart the test asks for
// - `board` and `releaseKeys`: device/cold-board through cargo, and release keys made outside the lab folder
import { spawnSync } from "node:child_process";
import { createHmac, createPublicKey, generateKeyPairSync, pbkdf2Sync, createHash, sign, verify, randomBytes, timingSafeEqual, type KeyObject } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "yaml";

export const root = join(import.meta.dirname, "..");
export const device = join(root, "device");
export const fixtures = join(root, "fixtures");
export const has = (rel: string) => existsSync(join(root, rel));
export const tmp = () => mkdtempSync(join(tmpdir(), "kit45-"));
export const tail = (s: string, n = 25) => s.trim().split("\n").slice(-n).join("\n");
export const jsonl = (file: string): any[] => readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
export const DAY = "2027-06-10";
/** "14:00" or "14:00:20" -> Thursday's ISO time. */
export const at = (hms: string) => `${DAY}T${hms.length === 5 ? hms + ":00" : hms}+05:00`;
export const ms = (iso: string) => Date.parse(iso);
export const hm = (iso: string) => iso.slice(11, 16);
export const load = (rel: string): Promise<any> => import(/* @vite-ignore */ join(root, rel)).catch((e) => ({ error: String(e) }));
export const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

// ---- The site and its day ----

export const SITE = "lahore-wh1";
export const site: any = parse(readFileSync(join(fixtures, "site.yaml"), "utf8"));
export const devices: { id: string; kind: string; via: string; area: string; firmware: string }[] = site.devices;
export const enrolled = new Set(devices.map((d) => d.id));
export const mqttDevices = devices.filter((d) => d.via === "mqtt").map((d) => d.id);
export const tags = devices.filter((d) => d.via === "ble").map((d) => d.id);
export const STRANGER = "tag-c4e7";
export const day: any[] = jsonl(join(fixtures, "thursday.jsonl"));
export const readingTypes = new Set(["mqtt", "ble", "chiller"]);
export const deviceOf = (l: any) => l.device ?? l.tag;
/** The id the twin keeps a reading by: the device, and the device's own time. */
export const idOf = (l: any) => `${deviceOf(l)}@${l.type === "chiller" ? l.status.written_at : l.at}`;
export const topic = (dev: string, kind: "reading" | "cmd") => `site/${SITE}/dev/${dev}/${kind}`;

// ---- Keys: made at run time, in a temporary folder ----

export type Keys = {
  dir: string;
  passwords: Record<string, string>;                // every mqtt device's broker password, and the gateway's
  deviceKeys: Record<string, { privateKey: KeyObject; publicKey: KeyObject }>;
  gateway: { privateKey: KeyObject; publicKey: KeyObject };
  tagKeys: string;                                   // the folder tag-sim keeps the tags' keys in (and the stranger's)
  tagKey: (tag: string) => Buffer | null;            // an enrolled tag's key, as Kamran gave it to the gateway
};

export function makeKeys(): Keys {
  const dir = tmp();
  const passwords: Record<string, string> = { gateway: b64url(randomBytes(18)) };
  const deviceKeys: Keys["deviceKeys"] = {};
  for (const d of mqttDevices) {
    passwords[d] = b64url(randomBytes(18));
    deviceKeys[d] = generateKeyPairSync("ed25519");
  }
  const tagKeys = join(dir, "tags");
  mkdirSync(tagKeys);
  const tagKey = (t: string) => {
    if (!tags.includes(t)) return null;            // not enrolled: no key was ever given for it
    const f = join(tagKeys, `${t}.key`);
    return existsSync(f) ? Buffer.from(readFileSync(f, "utf8").trim(), "hex") : null;
  };
  return { dir, passwords, deviceKeys, gateway: generateKeyPairSync("ed25519"), tagKeys, tagKey };
}

export const spki = (k: KeyObject) => k.export({ type: "spki", format: "der" }).toString("base64");

// ---- Cargo: the tags and the board ----

export function cargo(args: string[], env: Record<string, string> = {}, cwd = device) {
  const r = spawnSync("cargo", args, { cwd, encoding: "utf8", env: { ...process.env, CARGO_TERM_COLOR: "never", ...env }, maxBuffer: 64 << 20 });
  if (r.error) throw new Error(`cargo did not run (${r.error.message}). Is Rust installed?`);
  return { status: r.status, out: `${r.stdout}\n${r.stderr}`, stdout: r.stdout };
}

/** The tags' broadcasts in [from, until), each with its code, made with keys in keys.tagKeys. */
export function tagSim(keys: Keys, from: string, until: string): any[] {
  const out = join(keys.dir, `broadcasts-${from.replace(/:/g, "")}.jsonl`);
  const r = cargo(["run", "--quiet", "-p", "tag-sim", "--", "--fixture", join(fixtures, "thursday.jsonl"), "--keys", keys.tagKeys, "--out", out, "--from", from, "--until", until]);
  if (r.status !== 0) throw new Error(`device/tag-sim failed:\n${tail(r.out)}`);
  return existsSync(out) ? jsonl(out) : [];
}

/** The message a tag's code is made over. */
export const tagMessage = (b: any) => `${b.tag}|${b.at}|${Number(b.celsius).toFixed(1)}|${b.battery_pct}|${b.seq}`;
export const tagCode = (key: Buffer, b: any) => createHmac("sha256", key).update(tagMessage(b)).digest().subarray(0, 8).toString("hex");

/** device/cold-board through cargo. Returns its exit status, output, and the JSON it printed last, if any. */
export function board(args: string[]) {
  const r = cargo(["run", "--quiet", "-p", "cold-board", "--", ...args]);
  const last = r.stdout.trim().split("\n").reverse().find((l) => l.startsWith("{"));
  let json: any = null;
  try { json = last ? JSON.parse(last) : null; } catch { json = null; }
  return { ...r, json };
}

/** Release keys, made by scripts/sign.mjs in a temporary folder outside the lab folder. */
export async function releaseKeys() {
  const s: any = await import(/* @vite-ignore */ join(root, "scripts", "sign.mjs"));
  const dir = tmp();
  return {
    dir,
    test: s.newKey(dir, "release-test", "test"),
    production: s.newKey(dir, "release-production", "production"),
    stranger: s.newKey(dir, "someone-else", "test"),
    /** Copy an image (or write one) into the key folder and sign it with key `id`. */
    sign(image: string | object, id: string | null, name?: string) {
      const file = join(dir, name ?? (typeof image === "string" ? image.split("/").pop()! : "image.json"));
      if (typeof image === "string") cpSync(image, file); else writeFileSync(file, JSON.stringify(image, null, 2) + "\n");
      if (!id) return { image: file, sig: null as string | null };
      const sig = `${file}.sig`;
      writeFileSync(sig, JSON.stringify(s.signImage(file, join(dir, `${id}.key.pem`), id)) + "\n");
      return { image: file, sig };
    },
    trust(...ids: string[]) {
      const f = join(dir, `trust-${ids.join("+")}.yaml`);
      writeFileSync(f, s.trustList(ids.map((id) => join(dir, `${id}.pub`))));
      return f;
    },
  };
}

export const image = (v: string) => join(root, "firmware", `cold-room-${v}.json`);

/** cold-room-1's readings from Thursday, as the board's events, in [from, until). */
export function coldRoomEvents(from: string, until: string, dev = "cold-room-1") {
  return day.filter((l) => l.type === "mqtt" && l.device === dev && l.at >= at(from) && l.at < at(until))
    .map((l) => ({ at: l.at, type: "reading", celsius: l.reading.celsius }));
}

export function writeEvents(events: any[]) {
  const f = join(tmp(), "events.jsonl");
  writeFileSync(f, events.map((e) => JSON.stringify(e)).join("\n") + "\n");
  return f;
}

// ---- The stand-in broker ----

type Rule = { access: "read" | "write" | "readwrite" | "deny"; topic: string; pattern: boolean };

/** MQTT topic matching: + is one level, # the rest. */
export function matches(filter: string, t: string) {
  const f = filter.split("/"), p = t.split("/");
  for (let i = 0; i < f.length; i++) {
    if (f[i] === "#") return true;
    if (i >= p.length) return false;
    if (f[i] !== "+" && f[i] !== p[i]) return false;
  }
  return f.length === p.length;
}

/** Check a password against a line of a Mosquitto password file: $7$ (PBKDF2-SHA512) or $6$ (salted SHA-512). */
export function checkPassword(password: string, hash: string) {
  const p = hash.split("$");
  let want: Buffer, got: Buffer;
  if (p[1] === "7" && p.length === 5) {
    want = Buffer.from(p[4], "base64");
    got = pbkdf2Sync(password, Buffer.from(p[3], "base64"), Number(p[2]), want.length, "sha512");
  } else if (p[1] === "6" && p.length === 4) {
    want = Buffer.from(p[3], "base64");
    got = createHash("sha512").update(password).update(Buffer.from(p[2], "base64")).digest();
  } else return false;
  return want.length > 0 && got.length === want.length && timingSafeEqual(got, want);
}

export type BrokerFiles = { conf: string; passwd: string; acl: string };

export class StandInBroker {
  listeners: { port: number; certfile?: string; keyfile?: string; cafile?: string }[] = [];
  users = new Map<string, string>();
  rules = new Map<string, Rule[]>();   // by user; "%pattern" holds the patterns
  log: { kind: string; user: string; topic?: string; reason?: string }[] = [];
  clients = new Map<string, { subs: { filter: string; handler: (topic: string, message: string) => void }[] }>();

  constructor(files: BrokerFiles) {
    const conf = files.conf.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    const opt = new Map<string, string>();
    for (const l of conf) {
      const [k, ...v] = l.split(/\s+/);
      const val = v.join(" ");
      if (k === "listener") this.listeners.push({ port: Number(v[0]) });
      else if (["certfile", "keyfile", "cafile"].includes(k)) {
        const cur = this.listeners.at(-1);
        if (!cur) throw new Error(`mosquitto.conf: ${k} before any listener`);
        (cur as any)[k] = val;
      } else opt.set(k, val);
    }
    if (!this.listeners.length) throw new Error("mosquitto.conf has no listener");
    for (const l of this.listeners)
      if (!l.certfile || !l.keyfile) throw new Error(`mosquitto.conf: listener ${l.port} has no certfile and keyfile: every listener needs TLS`);
    if (opt.get("allow_anonymous") !== "false") throw new Error("mosquitto.conf must say allow_anonymous false");
    if (!opt.get("password_file")) throw new Error("mosquitto.conf has no password_file");
    if (!opt.get("acl_file")) throw new Error("mosquitto.conf has no acl_file");
    for (const l of files.passwd.split("\n").map((x) => x.trim()).filter((x) => x && !x.startsWith("#"))) {
      const i = l.indexOf(":");
      if (i < 1) throw new Error(`the password file has a line that is not user:hash`);
      this.users.set(l.slice(0, i), l.slice(i + 1));
    }
    let user: string | null = null;
    for (const l of files.acl.split("\n").map((x) => x.trim()).filter((x) => x && !x.startsWith("#"))) {
      const [k, ...v] = l.split(/\s+/);
      if (k === "user") { user = v.join(" "); continue; }
      if (k !== "topic" && k !== "pattern") throw new Error(`the ACL file: unknown line ${JSON.stringify(l)}`);
      const access = (["read", "write", "readwrite", "deny"].includes(v[0]) ? v.shift() : "readwrite") as Rule["access"];
      const rule = { access, topic: v.join(" "), pattern: k === "pattern" };
      const key = k === "pattern" ? "%pattern" : user;
      if (key === null) continue;                       // topic lines before any user are for anonymous clients: none here
      this.rules.set(key, [...(this.rules.get(key) ?? []), rule]);
    }
  }

  /** May user read (receive) or write (publish) on topic? Deny wins; otherwise any rule that grants it. */
  allowed(user: string, t: string, want: "read" | "write") {
    const rules = [...(this.rules.get(user) ?? []), ...(this.rules.get("%pattern") ?? []).map((r) => ({ ...r, topic: r.topic.replace(/%[uc]/g, user) }))];
    const hit = rules.filter((r) => matches(r.topic, t));
    if (hit.some((r) => r.access === "deny")) return false;
    return hit.some((r) => r.access === "readwrite" || r.access === want);
  }

  connect(user: string, password: string) {
    const hash = this.users.get(user);
    if (!user || !password) { this.log.push({ kind: "refused", user, reason: "anonymous" }); throw new Error("refused: anonymous clients are not allowed"); }
    if (!hash || !checkPassword(password, hash)) { this.log.push({ kind: "refused", user, reason: "bad user name or password" }); throw new Error(`refused: bad user name or password for ${user}`); }
    const c = { subs: [] as { filter: string; handler: (topic: string, message: string) => void }[] };
    this.clients.set(user, c);
    this.log.push({ kind: "connected", user });
    return {
      user,
      publish: (t: string, message: string) => this.publish(user, t, message),
      subscribe: (filter: string, handler: (topic: string, message: string) => void) => { c.subs.push({ filter, handler }); },
    };
  }

  disconnect(user: string) {
    this.clients.delete(user);
    this.log.push({ kind: "disconnected", user });
  }

  publish(user: string, t: string, message: string) {
    if (!this.clients.has(user)) { this.log.push({ kind: "refused", user, topic: t, reason: "not connected" }); return false; }
    if (/[+#]/.test(t) || !this.allowed(user, t, "write")) {
      this.log.push({ kind: "refused", user, topic: t, reason: "not allowed to publish here" });
      return false;
    }
    this.log.push({ kind: "published", user, topic: t });
    for (const [u, c] of this.clients)
      for (const s of c.subs) if (matches(s.filter, t) && this.allowed(u, t, "read")) s.handler(t, message);
    return true;
  }
}

// ---- The stand-in twin ----

export type TwinReading = { id: string; device: string; via: string; at: string; data: any };

export class StandInTwin {
  online = true;
  gateway: any = null;
  readings = new Map<string, TwinReading>();
  gaps = new Map<string, any>();
  received = 0;           // every reading that arrived, duplicates too
  duplicates = 0;
  envelopes = 0;
  refused: { id: string; why: string }[] = [];
  lostAcks = 0;
  loseAck: (ids: string[]) => boolean;
  enrolment: any;

  constructor(private keys: Keys, opts: { loseAck?: (ids: string[]) => boolean; enrolment?: any } = {}) {
    this.loseAck = opts.loseAck ?? (() => false);
    this.enrolment = opts.enrolment;
  }

  attach(gateway: any) { this.gateway = gateway; }

  /** A board's public key: from the twin's enrolment (Lab 45, Task 7) when it has one, else the key made for it. */
  private boardKey(device: string): { key: KeyObject | null; why?: string } {
    if (this.enrolment) {
      const k = this.enrolment.key(device);
      return k ? { key: createPublicKey({ key: Buffer.from(k, "base64"), format: "der", type: "spki" }) } : { key: null, why: "no key enrolled" };
    }
    return { key: this.keys.deviceKeys[device]?.publicKey ?? null };
  }

  private check(r: TwinReading): string | null {
    if (!enrolled.has(r.device)) return "not enrolled at the twin";
    const d = devices.find((x) => x.id === r.device)!;
    if (r.via !== d.via) return `${r.device} talks by ${d.via}, not ${r.via}`;
    if (r.via === "mqtt") {
      const { payload, signature } = r.data ?? {};
      if (typeof payload !== "string" || typeof signature !== "string") return "a board's reading without its own payload and signature";
      const { key, why } = this.boardKey(r.device);
      if (!key) return why ?? "no key";
      if (!verify(null, Buffer.from(payload), key, unb64url(signature))) {
        if (this.enrolment?.revoked) {
          const old = this.keys.deviceKeys[r.device]?.publicKey;
          if (old && this.enrolment.revoked(spki(old)) && verify(null, Buffer.from(payload), old, unb64url(signature))) return "signed with a revoked key";
        }
        return "the board's signature does not verify";
      }
      const p = JSON.parse(payload);
      if (p.device !== r.device || p.at !== r.at) return "the reading's device or time is not what the board signed";
    } else if (r.via === "ble") {
      const key = this.keys.tagKey(r.device);
      const b = r.data ?? {};
      if (!key || b.tag !== r.device || b.at !== r.at || typeof b.code !== "string" || tagCode(key, b) !== b.code) return "the tag's code does not match";
    }
    return null;
  }

  /** The gateway's link. Rejects when the link is down; otherwise checks the batch and answers what it confirmed. */
  async send(envelope: { gateway: string; body: string; signature: string }) {
    if (!this.online) throw new Error("offline: the site's link to the twin is down");
    this.envelopes++;
    if (typeof envelope?.body !== "string" || typeof envelope?.signature !== "string" ||
      !verify(null, Buffer.from(envelope.body), this.keys.gateway.publicKey, unb64url(envelope.signature)))
      throw new Error("refused: the batch is not signed with the gateway's enrolled key");
    const body = JSON.parse(envelope.body);
    const confirmed: string[] = [], refused: { id: string; why: string }[] = [];
    for (const r of body.readings ?? []) {
      this.received++;
      const why = this.check(r);
      if (why) { refused.push({ id: r.id, why }); this.refused.push({ id: r.id, why }); continue; }
      if (r.id !== `${r.device}@${r.at}`) { refused.push({ id: r.id, why: "an id that is not device@time" }); continue; }
      if (this.readings.has(r.id)) this.duplicates++;
      else this.readings.set(r.id, r);
      confirmed.push(r.id);
    }
    for (const g of body.gaps ?? []) {
      if (!enrolled.has(g.device)) { refused.push({ id: g.id, why: "not enrolled at the twin" }); continue; }
      this.gaps.set(g.id, g);
      confirmed.push(g.id);
    }
    if (this.loseAck(confirmed)) {
      this.lostAcks++;
      throw new Error("the link dropped before the twin's confirmation arrived");
    }
    return { confirmed, refused };
  }

  /** Every device behind the gateway, each on its own: its readings and its last one. */
  device(id: string) {
    const rs = [...this.readings.values()].filter((r) => r.device === id).sort((a, b) => a.at.localeCompare(b.at));
    return { id, count: rs.length, last: rs.at(-1) ?? null };
  }

  area(name: string) {
    return devices.filter((d) => d.area === name).map((d) => ({ ...this.device(d.id), kind: d.kind }));
  }

  /** A device's history, minute by minute in [from, until): a reading, a gap the gateway explained, or missing. */
  history(device: string, from: string, until: string) {
    const out: { minute: string; status: string }[] = [];
    const have = new Set([...this.readings.values()].filter((r) => r.device === device).map((r) => hm(r.at)));
    const gaps = [...this.gaps.values()].filter((g) => g.device === device);
    for (let t = ms(at(from)); t < ms(at(until)); t += 60_000) {
      const m = new Date(t + 5 * 3600_000).toISOString().slice(11, 16);
      const g = gaps.find((x) => hm(x.from) <= m && m <= hm(x.to));
      out.push({ minute: m, status: have.has(m) ? "reading" : g ? String(g.reason) : "missing" });
    }
    return out;
  }

  /** A command from the cloud for a device behind the gateway. Refused while the gateway is offline: never queued. */
  async command(cmd: { id: string; device: string; value: any; expires_at: string; from?: string }) {
    if (!this.online || !this.gateway) return { status: "refused", reason: "offline: the site's gateway is not connected, so the command is not sent and not kept" };
    return this.gateway.command(cmd);
  }
}

// ---- Running the site ----

export type Run = {
  gateway: any; twin: StandInTwin; broker: StandInBroker; keys: Keys; dir: string; chiller: string;
  asked: { person: string; request: any }[]; commands: { line: any; result: any }[];
  delivered: { device: string; message: string }[]; clients: Record<string, any>; clock: { now: number };
  restarts: { at: string; pendingBefore: number; pendingAfter: number }[];
};

/** Sign a board's reading as the board does: payload is JSON text, signature is Ed25519 over it, base64url. */
export function boardMessage(keys: Keys, dev: string, l: { at: string; seq?: number; reading: any }, key?: KeyObject) {
  const payload = JSON.stringify({ device: dev, at: l.at, seq: l.seq ?? 0, ...l.reading });
  return JSON.stringify({ payload, signature: b64url(sign(null, Buffer.from(payload), key ?? keys.deviceKeys[dev].privateKey)) });
}

export async function runSite(gw: any, o: {
  from: string; until: string;                        // HH:MM or HH:MM:SS, [from, until)
  linkDown?: [string, string][];                       // in place of the fixture's own link events
  restartAt?: string[];                                // HH:MM: after that minute's tick, the gateway is abandoned and a new one starts on its folder
  maxReadings?: number;
  lines?: (lines: any[]) => any[];                     // change the window's lines (Task 6: cold-room-1's evening)
  loseAck?: (ids: string[]) => boolean;
  keys?: Keys; enrolment?: any; files?: BrokerFiles;
  onTick?: (run: Run, minute: string) => Promise<void> | void;
}): Promise<Run> {
  const keys = o.keys ?? makeKeys();
  const files: BrokerFiles = o.files ?? gw.brokerConfig({ site: SITE, devices, passwords: keys.passwords });
  const broker = new StandInBroker(files);
  const twin = new StandInTwin(keys, { loseAck: o.loseAck, enrolment: o.enrolment });
  const dir = tmp();
  const chiller = join(dir, "chiller");
  mkdirSync(chiller);
  const clock = { now: ms(at(o.from)) };
  const run: Run = { gateway: null, twin, broker, keys, dir, chiller, asked: [], commands: [], delivered: [], clients: {}, clock, restarts: [] };
  for (const d of mqttDevices) {
    const c = broker.connect(d, keys.passwords[d]);
    c.subscribe(topic(d, "cmd"), (_t, message) => run.delivered.push({ device: d, message }));
    run.clients[d] = c;
  }
  const make = () => gw.createGateway({
    site: SITE, dir: join(dir, "gateway"), devices, broker, password: keys.passwords.gateway, tagKey: keys.tagKey,
    key: keys.gateway.privateKey, twin: { send: (e: any) => twin.send(e) }, chillerFolder: chiller,
    ask: (person: string, request: any) => run.asked.push({ person, request }), now: () => clock.now,
    ...(o.maxReadings ? { maxReadings: o.maxReadings } : {}),
  });
  mkdirSync(join(dir, "gateway"));
  run.gateway = make();
  await run.gateway.start();
  twin.attach(run.gateway);

  const broadcasts = new Map(tagSim(keys, o.from, o.until).map((b) => [`${b.at}|${b.tag}`, b]));
  let lines = day.filter((l) => l.at >= at(o.from) && l.at < at(o.until));
  if (o.lines) lines = o.lines(lines);
  const down = (t: number) => (o.linkDown ?? []).some(([a, b]) => t >= ms(at(a)) && t < ms(at(b)));
  if (o.linkDown) twin.online = !down(clock.now);

  const tick = async (minuteStart: number) => {
    clock.now = Math.min(minuteStart + 59_999, ms(at(o.until)));
    if (o.linkDown) twin.online = !down(clock.now);
    await run.gateway.tick();
    const m = new Date(minuteStart + 5 * 3600_000).toISOString().slice(11, 16);
    if (o.onTick) await o.onTick(run, m);
    if (o.restartAt?.includes(m)) {
      const before = run.gateway.pending().length;
      broker.disconnect("gateway");
      run.gateway = make();          // the old one is abandoned, as a power cut leaves it
      await run.gateway.start();
      twin.attach(run.gateway);
      run.restarts.push({ at: m, pendingBefore: before, pendingAfter: run.gateway.pending().length });
    }
  };

  let minute = Math.floor(ms(at(o.from)) / 60_000) * 60_000;
  for (const l of lines) {
    const t = ms(l.at);
    while (t >= minute + 60_000) { await tick(minute); minute += 60_000; }
    clock.now = t;
    if (o.linkDown) twin.online = !down(t);
    switch (l.type) {
      case "mqtt": run.clients[l.device]?.publish(topic(l.device, "reading"), boardMessage(keys, l.device, l)); break;
      case "ble": {
        const b = broadcasts.get(`${l.at}|${l.tag}`);
        if (b) run.gateway.heard(b);
        break;
      }
      case "chiller": {
        writeFileSync(join(chiller, "status.json.tmp"), JSON.stringify(l.status, null, 2));
        renameSync(join(chiller, "status.json.tmp"), join(chiller, "status.json"));
        break;
      }
      case "link": if (!o.linkDown) twin.online = l.up; break;
      case "command": run.commands.push({ line: l, result: await twin.command({ id: l.id, device: l.device, value: l.value, expires_at: l.expires_at, from: l.from }) }); break;
      default: break;
    }
  }
  while (minute < ms(at(o.until))) { await tick(minute); minute += 60_000; }
  return run;
}

/** Every reading line of Thursday in [from, until) from an enrolled device, by its id. */
export function expected(from: string, until: string) {
  return day.filter((l) => readingTypes.has(l.type) && enrolled.has(deviceOf(l)) && l.at >= at(from) && l.at < at(until));
}
