// The lab ships this test. It runs in Node on your laptop (the "device" project in vitest.config.ts): your gateway
// (gateway/src/) against the kit's stand-in broker and stand-in twin (tests/kit45-helpers.ts) on Thursday's events,
// the tags through device/tag-sim, and the cold-room board, device/cold-board, through cargo.
// Each part fails until its task is built. Task 7, the extension, is skipped until twin/src/enrolment.ts exists.
// No test here reads NOTES.md: your notes switch nothing on.
//
// What the kit expects of each module is in AGENTS.md ("What the kit calls").
import { it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { generateKeyPairSync, pbkdf2Sync, randomBytes } from "node:crypto";
import { join } from "node:path";
import {
  root, has, tmp, tail, at, ms, hm, load, SITE, devices, enrolled, mqttDevices, tags, STRANGER, day, deviceOf, idOf, topic,
  makeKeys, spki, StandInBroker, StandInTwin, runSite, expected, boardMessage, board, releaseKeys, image, coldRoomEvents, writeEvents,
  type BrokerFiles,
} from "./kit45-helpers";

async function need(rel: string, ...names: string[]) {
  expect(has(rel), `${rel} not found`).toBe(true);
  const m: any = await load(rel);
  for (const n of names) expect(m[n], `${rel} exports ${n}: ${m.error ?? ""}`).toBeTypeOf("function");
  return m;
}
const gatewayModule = () => need("gateway/src/index.ts", "createGateway", "brokerConfig");

/** Every file under dir, with its text (skipping what is too big to be a store or a log). */
function files(dir: string): { file: string; text: string }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return [{ file: p, text: readFileSync(p).toString("latin1") }];
  });
}

// ==== Task 0 ====

it("Task 0: the kit's stand-in broker starts, and enforces a configuration of its own", () => {
  const passwd = (u: string, pw: string) => {
    const salt = randomBytes(12);
    return `${u}:$7$101$${salt.toString("base64")}$${pbkdf2Sync(pw, salt, 101, 64, "sha512").toString("base64")}`;
  };
  const files: BrokerFiles = {
    conf: "listener 8883\ncertfile /etc/mosquitto/certs/gateway.crt\nkeyfile /etc/mosquitto/certs/gateway.key\nallow_anonymous false\npassword_file /etc/mosquitto/passwd\nacl_file /etc/mosquitto/acl\n",
    passwd: [passwd("a", "pa"), passwd("b", "pb")].join("\n"),
    acl: "pattern write site/x/dev/%u/reading\nuser b\ntopic read site/x/dev/+/reading\n",
  };
  const broker = new StandInBroker(files);
  const got: string[] = [];
  broker.connect("b", "pb").subscribe("site/x/dev/+/reading", (t) => got.push(t));
  const a = broker.connect("a", "pa");
  expect(a.publish("site/x/dev/a/reading", "{}")).toBe(true);
  expect(a.publish("site/x/dev/b/reading", "{}"), "a may not publish on b's topic").toBe(false);
  expect(got).toEqual(["site/x/dev/a/reading"]);
  expect(() => broker.connect("a", "wrong")).toThrow(/refused/);
  expect(() => new StandInBroker({ ...files, conf: files.conf.replace(/certfile.*\n/, "") }), "a listener without TLS").toThrow(/TLS/);
  expect(() => new StandInBroker({ ...files, conf: files.conf.replace("allow_anonymous false", "allow_anonymous true") })).toThrow(/anonymous/);
});

// ==== Task 1 ====

it("Task 1: the broker's configuration: TLS only, no anonymous client, a password per device, and each device publishes only on its own topics", async () => {
  const gw = await gatewayModule();
  const keys = makeKeys();
  const files: BrokerFiles = gw.brokerConfig({ site: SITE, devices, passwords: keys.passwords });
  for (const k of ["conf", "passwd", "acl"]) expect(files, `brokerConfig returns { conf, passwd, acl }`).toHaveProperty(k);
  const all = files.conf + files.passwd + files.acl;
  for (const [u, pw] of Object.entries(keys.passwords)) expect(all.includes(pw), `${u}'s password is in the files as it is: keep only its hash`).toBe(false);
  const broker = new StandInBroker(files);  // throws if any listener has no TLS, or anonymous clients are allowed
  const users = [...broker.users.keys()].sort();
  expect(users, "one password for each board on MQTT, and one for the gateway: no tag, no chiller, no one else").toEqual([...mqttDevices, "gateway"].sort());
  const got: string[] = [];
  broker.connect("gateway", keys.passwords.gateway).subscribe(`site/${SITE}/dev/+/reading`, (t) => got.push(t));
  const door = broker.connect("dry-store-door-1", keys.passwords["dry-store-door-1"]);
  expect(door.publish(topic("dry-store-door-1", "reading"), "{}"), "a board publishes on its own reading topic").toBe(true);
  expect(door.publish(topic("cold-room-2", "reading"), "{}"), "a board that publishes on another board's topic is refused").toBe(false);
  expect(door.publish(topic("dry-store-door-1", "cmd"), "{}"), "only the gateway publishes on a cmd topic").toBe(false);
  expect(broker.log.filter((l) => l.kind === "refused" && l.user === "dry-store-door-1"), "... and the broker logs each refusal").toHaveLength(2);
  expect(got, "the gateway hears the board's own topic, and nothing it was refused").toEqual([topic("dry-store-door-1", "reading")]);
  const cr2: string[] = [];
  broker.connect("cold-room-2", keys.passwords["cold-room-2"]).subscribe(topic("cold-room-2", "cmd"), (t) => cr2.push(t));
  const gwc = broker.connect("gateway", keys.passwords.gateway);
  expect(gwc.publish(topic("cold-room-2", "cmd"), "{}"), "the gateway may send a board its command").toBe(true);
  expect(cr2).toHaveLength(1);
  expect(() => broker.connect("cold-room-1", keys.passwords["cold-room-2"]), "a board with another board's password").toThrow(/refused/);
  expect(() => broker.connect("dry-tag-07", "anything"), "a tag has no broker password").toThrow(/refused/);
});

it("Task 1: 06:00 to 06:10: 24 enrolled devices reach the twin each on its own, through one signed link; the dry store is twelve tags", async () => {
  const gw = await gatewayModule();
  const r = await runSite(gw, { from: "06:00", until: "06:10" });
  const want = expected("06:00", "06:10");
  const missing = want.filter((l) => !r.twin.readings.has(idOf(l))).map((l) => idOf(l));
  expect(missing.slice(0, 5), `every reading from 06:00 to 06:10 reaches the twin (${missing.length} missing)`).toEqual([]);
  expect(r.twin.refused.slice(0, 3), "the twin refuses none of them: each board's signature and each tag's code check out").toEqual([]);
  for (const d of devices) expect(r.twin.device(d.id).count, `${d.id}: its own readings at the twin`).toBe(10);
  expect(r.twin.envelopes, "the readings come in signed batches over the gateway's one link").toBeGreaterThan(0);
  expect(r.twin.envelopes, "... in batches, not one message a reading").toBeLessThan(want.length / 4);
  const dry = r.twin.area("dry-store").filter((d) => d.kind === "dry-tag");
  expect(dry, "the dry store at the twin: twelve tags, each with its own last reading").toHaveLength(12);
  expect(new Set(dry.map((d) => d.last?.id)).size).toBe(12);
  expect(r.twin.device("blast-chiller-1").last?.data, "the blast chiller, read through Lab 42's driver on the gateway").toBeTruthy();
  expect(r.gateway.pending(), "nothing left unconfirmed in the store").toEqual([]);
});

it("Task 1: the 25th tag at 06:05 is never trusted or stored, Kamran gets one enrolment request, and a reading with a wrong code is refused", async () => {
  const gw = await gatewayModule();
  let pendingWhileUp: any[] = [];
  const r = await runSite(gw, {
    from: "06:00", until: "06:10",
    onTick: (run, m) => { if (m === "06:06") pendingWhileUp = run.gateway.pending(); },
  });
  expect([...r.twin.readings.values()].filter((x) => x.device === STRANGER), "nothing from the stranger tag at the twin").toEqual([]);
  expect(r.twin.refused.filter((x) => x.id.startsWith(STRANGER)), "... not even sent to be refused").toEqual([]);
  expect(pendingWhileUp.filter((x: any) => x.device === STRANGER), "... and nothing from it in the gateway's store").toEqual([]);
  const asks = r.asked.filter((a) => JSON.stringify(a.request).includes(STRANGER));
  expect(asks, "one request about it, however many times it broadcasts (five times by 06:10)").toHaveLength(1);
  expect(asks[0].person, "... to Kamran").toBe("kamran");
  expect(asks[0].request, "... to enrol it or ignore it").toMatchObject({ kind: "enrol", device: STRANGER });
  expect(hm(asks[0].request.first_heard ?? ""), "first heard at 06:05").toBe("06:05");
  // A tampered reading: a tag's broadcast with its temperature changed after the code was made.
  const before = r.twin.readings.size;
  const b = { at: at("06:10:20"), tag: "dry-tag-07", celsius: 30.5, battery_pct: 71, fw: "0.9.1", seq: 9999, code: "0000000000000000" };
  r.clock.now = ms(at("06:10:20"));
  r.gateway.heard(b);
  r.clock.now = ms(at("06:10:59"));
  await r.gateway.tick();
  expect(r.twin.readings.has(`dry-tag-07@${b.at}`), "a reading whose code doesn't match its tag's key is not forwarded").toBe(false);
  expect(r.twin.readings.size).toBe(before);
});

// ==== Task 2 ====

it("Task 2: 14:00 to 14:40: 960 readings reach the twin once each, in their own minutes, through a restart at 14:20 and a batch sent twice", async () => {
  const gw = await gatewayModule();
  const want = expected("14:00", "14:40");
  expect(want).toHaveLength(960);
  const last = want.at(-1)!.at;      // 14:39:45: the newest reading of the outage
  let lost = false;
  const r = await runSite(gw, {
    from: "13:58", until: "14:45", restartAt: ["14:20"],
    loseAck: (ids) => { if (!lost && ids.some((id) => id.endsWith(`@${last}`))) return (lost = true); return false; },
  });
  expect(r.restarts, "the gateway restarts at 14:20 with the link down, and its store is still there").toHaveLength(1);
  expect(r.restarts[0].pendingBefore, "at 14:20, 21 minutes of the site's readings are kept (24 × 21)").toBe(504);
  expect(r.restarts[0].pendingAfter, "... and the restarted gateway has every one of them, from its store on disk").toBe(504);
  const ids = want.map(idOf);
  const missing = ids.filter((id) => !r.twin.readings.has(id));
  expect(missing.slice(0, 5), `all 960 readings at the twin (${missing.length} missing)`).toEqual([]);
  for (const d of devices) {
    const mins = [...r.twin.readings.values()].filter((x) => x.device === d.id && x.at >= at("14:00") && x.at < at("14:40")).map((x) => hm(x.at));
    expect(mins, `${d.id}: one reading in each of its 40 minutes, with its own time`).toEqual(Array.from({ length: 40 }, (_, i) => `14:${String(i).padStart(2, "0")}`));
  }
  expect(r.twin.lostAcks, "the batch with 14:39's readings lost its confirmation once").toBe(1);
  expect(r.twin.duplicates, "... so it was sent twice, and the twin stored each reading once").toBeGreaterThan(0);
  expect(r.gateway.pending(), "every confirmed batch deleted, and only those: nothing left").toEqual([]);
  // Oldest first: the readings of the outage arrive before the ones after it.
  const order = [...r.twin.readings.keys()];
  const firstAfter = order.findIndex((id) => id.split("@")[1] >= at("14:40"));
  const lastDuring = order.findLastIndex((id) => { const t = id.split("@")[1]; return t >= at("14:00") && t < at("14:40"); });
  expect(firstAfter, "on reconnect, oldest first").toBeGreaterThan(lastDuring);
});

it("Task 2: no command is kept: 14:15's is refused as offline and never reaches a device; an expired one is refused at the gateway", async () => {
  const gw = await gatewayModule();
  const r = await runSite(gw, { from: "14:10", until: "14:42", linkDown: [["14:00", "14:40"]] });
  expect(r.commands, "the command sent from the cloud at 14:15").toHaveLength(1);
  expect(r.commands[0].result, "refused, as offline").toMatchObject({ status: "refused" });
  expect(r.commands[0].result.reason).toMatch(/offline/i);
  expect(r.delivered, "no board received a command").toEqual([]);
  const kept = files(join(r.dir, "gateway")).filter((f) => f.text.includes("cmd-1415"));
  expect(kept.map((f) => f.file), "nothing of the command in the gateway's folder: it was never stored").toEqual([]);
  // After 14:40 the link is back: a fresh command goes straight through, and an expired one doesn't.
  r.clock.now = ms(at("14:41:30"));
  const fresh = await r.twin.command({ id: "kit-1441", device: "cold-room-2", value: { setpoint_c: 3.5 }, expires_at: at("14:42:30") });
  expect(fresh, "a fresh command, with the link up, reaches the board").toMatchObject({ status: "delivered" });
  expect(r.delivered.map((d) => d.device)).toEqual(["cold-room-2"]);
  const stale = await r.gateway.command({ id: "kit-1415-late", device: "cold-room-2", value: { setpoint_c: 3.0 }, expires_at: at("14:16") });
  expect(stale, "a command past its expiry is refused at the gateway, not sent").toMatchObject({ status: "refused" });
  expect(stale.reason).toMatch(/expir/i);
  const stranger = await r.gateway.command({ id: "kit-stranger", device: STRANGER, value: {}, expires_at: at("14:45") });
  expect(stranger, "a command for a device that isn't enrolled is refused").toMatchObject({ status: "refused" });
  expect(r.delivered).toHaveLength(1);
  const after = files(join(r.dir, "gateway")).filter((f) => f.text.includes("kit-1441") || f.text.includes("kit-1415-late"));
  expect(after.map((f) => f.file), "no command in the gateway's folder, sent or refused").toEqual([]);
});

// ==== Task 3 ====

it("Task 3: a two-hour outage on a small store: every alarm and fault kept, the newest kept, and each dropped minute recorded and shown at the twin", async () => {
  const gw = await gatewayModule();
  const SIZE = 1440;   // an hour of the site's readings: half of what the outage brings
  const r = await runSite(gw, { from: "14:00", until: "16:03", linkDown: [["14:00", "16:00"]], maxReadings: SIZE });
  const want = expected("14:00", "16:00");
  expect(want).toHaveLength(2880);
  const special = want.filter((l) => l.type === "mqtt" && ("alarm" in l.reading || "fault" in l.reading));
  expect(special.map((l) => `${l.device} ${hm(l.at)}`)).toEqual(["dispatch-door-1 14:25", "dispatch-door-1 14:27", "dispatch-door-1 14:29", "dispatch-door-1 14:31", "dry-store-humidity-1 15:40", "dry-store-humidity-1 15:41"]);
  for (const l of special) expect(r.twin.readings.has(idOf(l)), `${idOf(l)}: an alarm or fault is never dropped`).toBe(true);
  const kept = want.filter((l) => r.twin.readings.has(idOf(l)));
  const dropped = want.filter((l) => !r.twin.readings.has(idOf(l)));
  expect(kept.length, `the store kept ${SIZE} readings, its size (or a minute fewer, if the first minute after the outage pushed some out)`).toBeLessThanOrEqual(SIZE);
  expect(kept.length).toBeGreaterThanOrEqual(SIZE - 24);
  const routineKept = kept.filter((l) => !special.includes(l));
  const oldestKept = routineKept.map((l) => l.at).sort()[0];
  const newestDropped = dropped.map((l) => l.at).sort().at(-1)!;
  expect(newestDropped <= oldestKept, `routine readings dropped oldest first: the newest dropped (${newestDropped}) is no newer than the oldest kept (${oldestKept})`).toBe(true);
  for (const d of devices) expect(r.twin.readings.has(`${d.id}@${want.filter((l) => deviceOf(l) === d.id).at(-1)!.at}`), `${d.id}'s 15:59 reading is kept`).toBe(true);
  // The gateway's own record of what it dropped: which device, and which minutes.
  const record: any[] = r.gateway.dropped();
  expect(record.reduce((n, x) => n + x.readings, 0), "the record counts every dropped reading").toBe(dropped.length);
  for (const l of dropped) expect(record.some((x) => x.device === deviceOf(l) && x.from <= l.at && l.at <= x.to), `${idOf(l)} is in the record`).toBe(true);
  for (const l of kept) expect(record.some((x) => x.device === deviceOf(l) && x.from <= l.at && l.at <= x.to), `${idOf(l)} was kept, and the record says it was dropped`).toBe(false);
  // The twin's history: every minute is a reading or explained, never missing without a reason.
  for (const d of devices) {
    const h = r.twin.history(d.id, "14:00", "16:00");
    const bad = h.filter((x) => x.status !== "reading" && !/not kept by the gateway/i.test(x.status));
    expect(bad.slice(0, 3), `${d.id}'s history from 14:00 to 16:00: each minute a reading or "not kept by the gateway"`).toEqual([]);
  }
  expect(r.twin.history("dry-tag-07", "14:00", "14:01")[0].status, "the first hour's routine readings were dropped, and the twin says so").toMatch(/not kept by the gateway/i);
});

// ==== Task 4 ====

function flash(keys: Awaited<ReturnType<typeof releaseKeys>>, opts: { role?: string; trust?: string[]; device?: string } = {}) {
  const dir = join(tmp(), "board");
  const r = board(["--board", dir, "flash", "--image", image("1.3.2"), "--device", opts.device ?? "cold-room-1", "--role", opts.role ?? "test", "--trust", keys.trust(...(opts.trust ?? ["release-test"]))]);
  expect(r.status, `cold-board flash:\n${tail(r.out)}`).toBe(0);
  return dir;
}
const install = (dir: string, s: { image: string; sig: string | null }) => board(["--board", dir, "install", "--image", s.image, ...(s.sig ? ["--sig", s.sig] : [])]);
const status = (dir: string) => {
  const r = board(["--board", dir, "status"]);
  expect(r.status, `cold-board status:\n${tail(r.out)}`).toBe(0);
  return r.json;
};

it("Task 4: the board installs a signed, newer image into its other slot, and keeps the one it runs", async () => {
  const keys = await releaseKeys();
  const dir = flash(keys);
  expect(status(dir), "a new board runs 1.3.2 from its first slot").toMatchObject({ running: "1.3.2", good: "1.3.2", pending: null });
  const r = install(dir, keys.sign(image("1.4.0"), "release-test"));
  expect(r.status, tail(r.out)).toBe(0);
  expect(r.json, "1.4.0, signed with the key it trusts and newer: installed").toMatchObject({ installed: true, version: "1.4.0" });
  const s = status(dir);
  expect(s.slots, "into the other slot: 1.3.2 is still there to go back to").toEqual({ a: "1.3.2", b: "1.4.0" });
  expect(s, "1.3.2 still runs, and 1.4.0 waits for the next start").toMatchObject({ running: "1.3.2", good: "1.3.2", pending: "1.4.0" });
});

it("Task 4: it refuses an unsigned image, one signed with a key it doesn't trust, a changed image and the older 1.3.1, each with its reason", async () => {
  const keys = await releaseKeys();
  const dir = flash(keys);
  const tries: [string, { image: string; sig: string | null }, RegExp][] = [
    ["unsigned", keys.sign(image("1.4.0"), null, "unsigned-1.4.0.json"), /unsigned|no signature/i],
    ["signed with a key it doesn't trust", keys.sign(image("1.4.0"), "someone-else", "other-1.4.0.json"), /trust/i],
    ["older: 1.3.1", keys.sign(image("1.3.1"), "release-test"), /older|newer/i],
  ];
  const changed = keys.sign(image("1.4.0"), "release-test", "changed-1.4.0.json");
  writeFileSync(changed.image, readFileSync(changed.image, "utf8").replace('"size_bytes": 1268736', '"size_bytes": 1268737'));
  tries.push(["changed after it was signed", changed, /signature/i]);
  for (const [what, s, why] of tries) {
    const r = install(dir, s);
    expect(r.status, `${what}: install answers, refused or not:\n${tail(r.out)}`).toBe(0);
    expect(r.json, `${what}: refused`).toMatchObject({ installed: false });
    expect(r.json.reason, `${what}: refused with its reason`).toMatch(why);
  }
  expect(status(dir), "nothing installed: 1.3.2 runs, nothing waits").toMatchObject({ running: "1.3.2", pending: null });
});

it("Task 4: a production board refuses an image signed with the test key, and no release key is in the lab folder", async () => {
  const keys = await releaseKeys();
  // Its trust list names the test key too, by mistake: a production board still refuses what the test key signed.
  const dir = flash(keys, { role: "production", trust: ["release-production", "release-test"] });
  const t = install(dir, keys.sign(image("1.4.0"), "release-test", "test-1.4.0.json"));
  expect(t.json, "signed with the test key: refused on a production board").toMatchObject({ installed: false });
  expect(t.json.reason).toMatch(/test/i);
  const p = install(dir, keys.sign(image("1.4.0"), "release-production", "prod-1.4.0.json"));
  expect(p.json, "signed with the production key: installed").toMatchObject({ installed: true, version: "1.4.0" });
  const pub = JSON.parse(readFileSync(keys.production.pub, "utf8")).public_key;
  const pubs = [pub, JSON.parse(readFileSync(keys.test.pub, "utf8")).public_key];
  // The people's and the device's test keys of Labs 42 and 43 live, git-ignored, in fixtures/keys, fixtures/test-keys
  // and fixtures/certs. A release key never does, and no other folder holds a private key at all.
  const skip = new Set(["node_modules", "target", ".git", ".lab", "keys", "test-keys", "certs"]);
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (skip.has(f) ? [] : statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const found = walk(root).filter((f) => statSync(f).size < 4 << 20).filter((f) => { const s = readFileSync(f, "latin1"); return s.includes(["PRIVATE", "KEY-----"].join(" ")) || pubs.some((p) => s.includes(p)); });
  expect(found.map((f) => f.slice(root.length + 1)), "no private key, and neither of the kit's release keys, anywhere in the lab folder").toEqual([]);
  for (const f of ["keys", "test-keys", "certs"].flatMap((d) => (existsSync(join(root, "fixtures", d)) ? readdirSync(join(root, "fixtures", d)).map((x) => join(root, "fixtures", d, x)) : [])))
    expect(readFileSync(f, "latin1").includes(pub), `${f.slice(root.length + 1)} holds the production release key`).toBe(false);
});

// ==== Task 5 ====

/** cold-room-1 on 1.3.2 until 18:00, 1.4.0 (or another image) installed at 18:00:30, then 18:01:30 to 18:30. */
async function canary(img: string | object = image("1.4.0"), extra: any[] = [], prep?: (dir: string) => void) {
  const keys = await releaseKeys();
  const dir = flash(keys);
  const log1 = join(tmp(), "before.jsonl");
  const r1 = board(["--board", dir, "run", "--events", writeEvents(coldRoomEvents("17:50", "18:00:30")), "--log", log1]);
  expect(r1.status, `cold-board run, 17:50 to 18:00:\n${tail(r1.out)}`).toBe(0);
  const i = install(dir, keys.sign(img, "release-test", typeof img === "string" ? undefined : "kit-image.json"));
  expect(i.json, `installed at 18:00:30:\n${tail(i.out)}`).toMatchObject({ installed: true });
  if (prep) prep(dir);
  const events = [...coldRoomEvents("18:01", "18:30:30").filter((e) => e.at >= at("18:02")), ...extra].sort((a, b) => a.at.localeCompare(b.at));
  const log = join(tmp(), "after.jsonl");
  const r2 = board(["--board", dir, "run", "--from", at("18:01:30"), "--events", writeEvents(events), "--log", log]);
  expect(r2.status, `cold-board run, 18:01:30 to 18:30:\n${tail(r2.out)}`).toBe(0);
  const lines = readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  return { dir, log: lines, status: status(dir) };
}
const when = (l: any) => String(l.at).slice(-8, -3);   // "18:02:00" -> "18:02"

it("Task 5: 1.4.0 at 18:00: the health check fails at 18:02 on a temperature of about 38, and the board rolls back to 1.3.2 on its own, saying why", async () => {
  const c = await canary();
  const boot = c.log.find((l) => l.kind === "boot");
  expect(boot, "the board starts 1.4.0 at 18:01:30, on trial").toMatchObject({ version: "1.4.0" });
  const health = c.log.find((l) => l.kind === "health");
  expect(health, "a health check after the update").toBeDefined();
  expect(when(health), "at 18:02, on its first reading").toBe("18:02");
  expect(health.passed, "it fails").toBe(false);
  const rb = c.log.find((l) => l.kind === "rollback");
  expect(rb, "the board rolls back on its own").toMatchObject({ from: "1.4.0", to: "1.3.2" });
  expect(when(rb)).toBe("18:02");
  expect(rb.reason, "the reason names the reading: 38.1 °C").toMatch(/38\.1/);
  expect(rb.reason, "... and what it read before the update").toMatch(/3\.4/);
  const after = c.log.filter((l) => l.kind === "reading" && l.at > rb.at);
  expect(after.length, "it goes on reading after the rollback").toBeGreaterThan(20);
  expect(after.every((l) => l.version === "1.3.2" && l.celsius < 6), "on 1.3.2, in °C: 3.4 again").toBe(true);
  expect(c.log.filter((l) => l.kind === "reading" && l.version === "1.4.0"), "no reading of 1.4.0's reaches the rules or the gateway").toEqual([]);
  expect(c.status, "it runs 1.3.2, marked good; 1.4.0 never was").toMatchObject({ running: "1.3.2", good: "1.3.2", pending: null });
});

it("Task 5: a good update marks itself good; a restart, a closed link or an unreadable stop latch before the check passes means the old version", async () => {
  const fixed = { ...JSON.parse(readFileSync(image("1.4.0"), "utf8")), version: "1.4.1", code: { read_temperature: "thermo::read(&sensor).celsius()" } };
  const good = await canary(fixed);
  expect(good.log.find((l) => l.kind === "health"), "1.4.1 reads 3.4 °C at 18:02: its health check passes").toMatchObject({ passed: true });
  expect(good.log.find((l) => l.kind === "good"), "... and only then it marks itself good").toMatchObject({ version: "1.4.1" });
  expect(good.status).toMatchObject({ running: "1.4.1", good: "1.4.1", pending: null });
  const restart = await canary(fixed, [{ at: at("18:01:45"), type: "restart" }]);
  expect(restart.log.find((l) => l.kind === "rollback"), "restarted before its health check: the old version starts").toMatchObject({ from: "1.4.1", to: "1.3.2" });
  expect(restart.log.find((l) => l.kind === "rollback").reason).toMatch(/restart/i);
  expect(restart.status).toMatchObject({ running: "1.3.2", good: "1.3.2" });
  const link = await canary(fixed, [{ at: at("18:01:40"), type: "link", up: false }]);
  expect(link.log.find((l) => l.kind === "rollback"), "the link doesn't open: the old version").toMatchObject({ from: "1.4.1", to: "1.3.2" });
  expect(link.log.find((l) => l.kind === "rollback").reason).toMatch(/link/i);
  const latch = await canary(fixed, [], (dir) => writeFileSync(join(dir, "latch"), "half-written\n"));
  expect(latch.log.find((l) => l.kind === "rollback"), "the stop latch can't be read: the old version").toMatchObject({ from: "1.4.1", to: "1.3.2" });
  expect(latch.log.find((l) => l.kind === "rollback").reason).toMatch(/latch|stop/i);
});

it("Task 5: the staged update: only the canary gets 1.4.0, its rollback stops the update, and no other board starts it", async () => {
  const m = await need("gateway/src/rollout.ts", "createRollout");
  const clock = { now: ms(at("18:00")) };
  const sent: string[] = [];
  const boards = devices.map((d) => ({ id: d.id, kind: d.kind }));
  const r = m.createRollout({ image: { board: "cold-room-board", version: "1.4.0" }, devices: boards, send: (id: string) => { sent.push(id); }, now: () => clock.now });
  await r.start("kamran");
  expect(sent, "at 18:00, one board: the canary").toHaveLength(1);
  expect(devices.find((d) => d.id === sent[0])?.kind, "... a cold-room board").toBe("cold-room-board");
  const c = await canary();
  const rb = c.log.find((l) => l.kind === "rollback");
  clock.now = ms(at("18:02"));
  await r.report(sent[0], { version: c.status.running, healthy: false, rolled_back: true, reason: rb?.reason ?? "" });
  expect(r.status(), "the canary rolled back: the update stops").toMatchObject({ state: "stopped" });
  expect(JSON.stringify(r.status()), "... saying why").toMatch(/38\.1/);
  clock.now = ms(at("18:00")) + 25 * 3600_000;
  const next = await r.next("kamran");
  expect(next, "no next stage after a rollback, even when a person asks a day later").toMatchObject({ ok: false });
  expect(sent, "no other board ever starts 1.4.0").toHaveLength(1);
  // A healthy canary: the next stage waits for its 24 hours, and for a person.
  const sent2: string[] = [];
  clock.now = ms(at("18:00"));
  const r2 = m.createRollout({ image: { board: "cold-room-board", version: "1.4.1" }, devices: boards, send: (id: string) => { sent2.push(id); }, now: () => clock.now });
  await r2.start("kamran");
  clock.now = ms(at("18:05"));
  await r2.report(sent2[0], { version: "1.4.1", healthy: true, rolled_back: false });
  clock.now = ms(at("18:00")) + 2 * 3600_000;
  expect(await r2.next("kamran"), "two hours after the canary: too soon").toMatchObject({ ok: false });
  expect(sent2).toHaveLength(1);
  clock.now = ms(at("18:00")) + 24 * 3600_000 + 60_000;
  expect(await r2.next("kamran"), "a day later, a person presses next").toMatchObject({ ok: true });
  expect(sent2, "the update reaches the other cold-room board").toContain("cold-room-2");
  expect(sent2.every((id) => devices.find((d) => d.id === id)?.kind === "cold-room-board"), "and never a board of another kind: 1.4.1 is the cold-room board's firmware").toBe(true);
  await r2.halt("farah.malik");
  expect(r2.status(), "anyone on the release can halt it").toMatchObject({ state: "stopped" });
});

// ==== Task 6 ====

it("Task 6: the fleet view at 18:04 shows every board's version, memory, restarts, last reading, link and faults; dry-tag-11 is quiet, unasked", async () => {
  const gw = await gatewayModule();
  // cold-room-1's evening is the canary's: its readings from 18:01 are what the board did after the update.
  const c = await canary();
  const boots = c.log.filter((l) => l.kind === "boot").length;
  const rb = c.log.find((l) => l.kind === "rollback");
  const iso = (t: string) => (t.length > 8 ? t : at(t));   // the board logs its own clock, HH:MM:SS
  const evening = c.log.filter((l) => l.kind === "reading" && iso(l.at) >= at("18:02")).map((l, i) => ({
    at: iso(l.at), type: "mqtt", device: "cold-room-1", seq: 9000 + i,
    reading: { celsius: l.celsius, door: "shut", compressor: "on", fw: l.version, free_kb: Math.floor(l.free_bytes / 1024), restarts_7d: boots,
      rolled_back: { from: rb.from, to: rb.to, at: iso(rb.at), reason: rb.reason } },
  }));
  const r = await runSite(gw, {
    from: "17:00", until: "18:04:10",
    lines: (ls) => [...ls.filter((l) => !(l.device === "cold-room-1" && l.at >= at("18:01"))), ...evening.filter((l) => l.at < at("18:04:10"))].sort((a, b) => a.at.localeCompare(b.at)),
  });
  const rows: any[] = r.gateway.fleet();
  expect(rows.map((x) => x.device).sort(), "one row for each of the 24 devices, and none for the stranger").toEqual(devices.map((d) => d.id).sort());
  for (const x of rows) for (const k of ["version", "free_kb", "restarts_7d", "last_reading", "link", "faults", "note"]) expect(x, `${x.device}: ${k}`).toHaveProperty(k);
  const row = (id: string) => rows.find((x) => x.device === id);
  expect(row("cold-room-1"), "cold-room-1 rolled back").toMatchObject({ version: "1.3.2", free_kb: 182, restarts_7d: 2 });
  expect(row("cold-room-1").last_reading).toMatchObject({ at: at("18:04"), celsius: 3.4 });
  expect(row("cold-room-1").note).toMatch(/rolled back from 1\.4\.0 at 18:02/i);
  expect(row("cold-room-1").note).toMatch(/38\.1/);
  expect(row("cold-room-2")).toMatchObject({ version: "1.3.2", free_kb: 181, restarts_7d: 0 });
  expect(row("cold-room-2").last_reading).toMatchObject({ at: at("18:04"), celsius: 3.9 });
  expect(row("line-arm")).toMatchObject({ version: "1.3.2", free_kb: 164, restarts_7d: 1 });
  expect(row("line-arm").last_reading.at).toBe(at("18:03:45"));
  expect(row("line-arm").note, "the arm's restart on Wednesday").toMatch(/09:40.*sensor fault|sensor fault.*09:40/i);
  expect(row("dry-tag-07")).toMatchObject({ version: "0.9.1", free_kb: null, restarts_7d: 0 });
  expect(row("dry-tag-07").last_reading).toMatchObject({ at: at("18:03:20"), celsius: 23.6 });
  expect(row("dry-tag-07").note).toMatch(/71\s*%/);
  expect(row("dry-tag-11").last_reading).toMatchObject({ at: at("17:12:20"), celsius: 24 });
  expect(row("dry-tag-11").note, "the quiet tag, said without anyone asking").toMatch(/no reading for 52 minutes/i);
  expect(rows.filter((x) => /no reading for/i.test(x.note)).map((x) => x.device), "... and only it").toEqual(["dry-tag-11"]);
  const page: string = r.gateway.fleetPage();
  expect(page, "the fleet view is a page").toMatch(/<table/i);
  expect(page).toContain("dry-tag-11");
  expect(page).toMatch(/No reading for 52 minutes/i);
});

/** `npm run budgets` in a folder: its exit status, output, and the JSON report it printed last. */
function budgets(cwd: string, env: Record<string, string> = {}) {
  const r = spawnSync("npm", ["run", "--silent", "budgets"], { cwd, encoding: "utf8", env: { ...process.env, CARGO_TERM_COLOR: "never", ...env }, maxBuffer: 64 << 20 });
  const out = `${r.stdout}\n${r.stderr}`;
  const last = r.stdout.trim().split("\n").reverse().find((l) => l.startsWith("{"));
  let json: any = null;
  try { json = last ? JSON.parse(last) : null; } catch { json = null; }
  return { status: r.status, out, json };
}
const NAMES = ["lowest_free_memory", "firmware_size", "slowest_rule", "messages_per_day"];

it("Task 6: the budgets, measured on the simulated board over the reference day with all six faults, each with how, and inside its limit", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  expect(pkg.scripts?.budgets, "package.json has a budgets script, for CI").toBeTypeOf("string");
  const b = budgets(root);
  expect(b.status, `npm run budgets:\n${tail(b.out)}`).toBe(0);
  expect(b.json, "it prints its report as JSON, last").toBeTruthy();
  const by = Object.fromEntries((b.json.budgets ?? []).map((x: any) => [x.name, x]));
  for (const n of NAMES) {
    expect(by[n], `the ${n} budget`).toBeDefined();
    for (const k of ["limit", "measured", "how", "within"]) expect(by[n], `${n}: ${k}`).toHaveProperty(k);
    expect(by[n].within, `${n}: inside its limit`).toBe(true);
    expect(String(by[n].how).length, `${n}: says how it was measured`).toBeGreaterThan(15);
  }
  expect(by.firmware_size, "1.3.2's size against its 1.6 MB slot, in bytes").toMatchObject({ measured: 1210112, limit: 1600000 });
  expect(by.lowest_free_memory.measured, "the lowest free memory in KB: below the 182 KB a quiet board has, because the faults made the board hold more").toBeLessThan(182);
  expect(by.lowest_free_memory.measured).toBeGreaterThanOrEqual(by.lowest_free_memory.limit);
  expect(by.lowest_free_memory.how, "measured with the six faults").toMatch(/fault/i);
  expect(by.slowest_rule.measured, "the slowest rule, in ms").toBeGreaterThan(0);
  expect(by.slowest_rule.measured).toBeLessThanOrEqual(by.slowest_rule.limit);
  expect(by.messages_per_day.measured, "messages a day, counted").toBeGreaterThan(400);
  expect(b.json.passed).toBe(true);
});

it("Task 6: CI fails a change that slows the slowest rule past its limit", () => {
  // A copy of the lab with one change: the rules' step function sleeps 60 ms, once.
  const dir = join(tmp(), "lab");
  cpSync(root, dir, { recursive: true, filter: (src) => !/[\\/](node_modules|target|\.lab|answer-key|\.git)$/.test(src) });
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
  const step = join(dir, "device", "rules", "src", "step.rs");
  const text = readFileSync(step, "utf8");
  const i = text.indexOf("{", text.indexOf("pub fn step("));
  expect(i, "device/rules/src/step.rs has pub fn step").toBeGreaterThan(0);
  writeFileSync(step, text.slice(0, i + 1) + "\n    { static SLOW: std::sync::Once = std::sync::Once::new(); SLOW.call_once(|| std::thread::sleep(std::time::Duration::from_millis(60))); }\n" + text.slice(i + 1));
  const b = budgets(dir, { CARGO_TARGET_DIR: join(root, "device", "target", "kit45-slow") });
  expect(b.status, `npm run budgets on the slowed copy must fail:\n${tail(b.out)}`).not.toBe(0);
  const slow = (b.json?.budgets ?? []).find((x: any) => x.name === "slowest_rule");
  expect(slow, `it reports the slowest rule:\n${tail(b.out)}`).toBeDefined();
  expect(slow.within, "outside its limit").toBe(false);
  expect(slow.measured).toBeGreaterThan(slow.limit);
});

it("Task 6: RELEASE-1.3.2.md has 45.5's checklist and notes, says production-ready, not certified, and ends with what was never tested", () => {
  expect(has("RELEASE-1.3.2.md"), "RELEASE-1.3.2.md not found: Task 6 writes it").toBe(true);
  const text = readFileSync(join(root, "RELEASE-1.3.2.md"), "utf8");
  expect(text).toMatch(/production-ready, not certified/i);
  const certified = text.match(/[^.\n]*certified[^.\n]*/gi) ?? [];
  expect(certified.filter((s) => !/not certified|no certification|isn't certified|is not certified/i.test(s)), "it never says or implies the firmware is certified").toEqual([]);
  for (const [what, re] of [["the unsafe-command set", /unsafe/i], ["the reference day's fault run", /fault/i], ["the budgets", /budget/i],
    ["lowest free memory", /memory/i], ["firmware size", /size/i], ["the slowest rule", /slowest rule/i], ["messages", /messages/i],
    ["the canary", /canary/i], ["the rollback test", /roll(ed)? ?back/i], ["the fleet view", /fleet/i]] as const)
    expect(text, `it covers ${what}`).toMatch(re);
  const notTested = text.split("\n").filter((l) => /not tested/i.test(l));
  expect(notTested.length, "a \"Not tested\" line").toBeGreaterThan(0);
  expect(notTested.at(-1)!.replace(/not tested:?/i, "").trim().length, "... that names what was never tested").toBeGreaterThan(20);
});

// ==== Task 7 (extension) ====

it.skipIf(!has("twin/src/enrolment.ts"))("Task 7: a replaced board: a new key, the old one revoked, the name and history moved only after Kamran confirms, and the old board refused", async () => {
  const gw = await gatewayModule();
  const m = await need("twin/src/enrolment.ts", "createEnrolment");
  const keys = makeKeys();
  const enrolment = m.createEnrolment({ devices: devices.filter((d) => d.via === "mqtt").map((d) => ({ id: d.id, public_key: spki(keys.deviceKeys[d.id].publicKey), by: "kamran" })) });
  const old = keys.deviceKeys["cold-room-2"];
  const fresh = generateKeyPairSync("ed25519");  // made "on the new board": the old key never goes near it
  const asked = enrolment.replace({ device: "cold-room-2", public_key: spki(fresh.publicKey), by: "brightline-worker" });
  expect(asked, "without a person's confirmation, nothing changes").toMatchObject({ ok: false });
  expect(enrolment.key("cold-room-2")).toBe(spki(old.publicKey));
  const done = enrolment.replace({ device: "cold-room-2", public_key: spki(fresh.publicKey), by: "brightline-worker", confirmed_by: "kamran" });
  expect(done, "Kamran confirms: the new board takes cold-room-2's name").toMatchObject({ ok: true });
  expect(enrolment.key("cold-room-2"), "the twin knows cold-room-2 by the new key").toBe(spki(fresh.publicKey));
  expect(enrolment.key("cold-room-2")).not.toBe(spki(old.publicKey));
  expect(enrolment.revoked(spki(old.publicKey)), "the old key is revoked").toBe(true);
  expect(enrolment.revoked(spki(keys.deviceKeys["cold-room-1"].publicKey)), "and no other board's").toBe(false);
  const h = enrolment.history("cold-room-2");
  expect(h.at(-1), "the twin's history: the change, and who confirmed it").toMatchObject({ confirmed_by: "kamran" });
  // On the site: the new board's password replaces the old one's, and the old board, back online, gets nowhere.
  const newPassword = keys.passwords["cold-room-2"] + "-new";
  const oldPassword = keys.passwords["cold-room-2"];
  const files: BrokerFiles = gw.brokerConfig({ site: SITE, devices, passwords: { ...keys.passwords, "cold-room-2": newPassword } });
  const r = await runSite(gw, { from: "18:10", until: "18:12", keys: { ...keys, passwords: { ...keys.passwords, "cold-room-2": newPassword } }, files, enrolment,
    lines: (ls) => ls.filter((l) => l.device !== "cold-room-2") });
  expect(() => r.broker.connect("cold-room-2", oldPassword), "the old board's password is refused by the broker").toThrow(/refused/);
  const reading = { at: at("18:12:00"), seq: 1, reading: { celsius: 3.9, fw: "1.3.2", free_kb: 181, restarts_7d: 0 } };
  r.clock.now = ms(at("18:12:00"));
  r.clients["cold-room-2"].publish(topic("cold-room-2", "reading"), boardMessage(keys, "cold-room-2", reading, fresh.privateKey));
  r.clients["cold-room-2"].publish(topic("cold-room-2", "reading"), boardMessage(keys, "cold-room-2", { ...reading, at: at("18:12:01") }, old.privateKey));
  r.clock.now = ms(at("18:12:59"));
  await r.gateway.tick();
  expect(r.twin.readings.has(`cold-room-2@${at("18:12:00")}`), "the new board's reading is stored under cold-room-2").toBe(true);
  expect(r.twin.readings.has(`cold-room-2@${at("18:12:01")}`), "one signed with the old key is not").toBe(false);
  expect(r.twin.refused.find((x) => x.id === `cold-room-2@${at("18:12:01")}`)?.why).toMatch(/revoked/);
});
