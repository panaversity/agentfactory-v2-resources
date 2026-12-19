// The lab ships this test. It runs in the site twin's own Workers runtime (the "twin" project in vitest.config.ts,
// with twin/cloudflare.config.ts), and plays the cold room's device over a real WebSocket to your twin.
// Task 2 fails until the twin is built; Task 3 until it reconciles a gap. The device's side of Task 3 is in
// tests/kit42.test.ts. What the kit expects of the twin is in AGENTS.md ("The site twin").
import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { it, expect } from "vitest";
import gapText from "../fixtures/gap.jsonl?raw";

const ORG = "lahore-foods";
const DEVICE = "cold-room-1";
const E: any = env;
const gap = gapText.trim().split("\n").map((l: string) => JSON.parse(l));
const PING = '{"type":"ping"}';
const PONG = '{"type":"pong"}';

function need() {
  expect(E.SITE, "the twin has no SITE binding: Task 2 adds the site twin's Durable Object to twin/cloudflare.config.ts").toBeDefined();
  expect(E.ENROLLMENT, "the twin has no ENROLLMENT binding: Task 2 adds the KV namespace that enrolls each device's public key").toBeDefined();
}
const twin = (site: string): any => E.SITE.get(E.SITE.idFromName(`org:${ORG}:site:${site}`));
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const b64url = (b: Uint8Array) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, f: () => Promise<T>, ok: (x: T) => boolean): Promise<T> {
  let last: T | undefined;
  for (let i = 0; i < 100; i++) { last = await f(); if (ok(last)) return last; await sleep(20); }
  throw new Error(`waited for ${what}; last saw ${JSON.stringify(last)?.slice(0, 600)}`);
}

/** Enroll a device key for a site: the kit writes what an operator would, the public key and who it belongs to. */
async function enroll(site: string, deviceId = DEVICE) {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const spki = new Uint8Array((await crypto.subtle.exportKey("spki", pair.publicKey)) as ArrayBuffer);
  const keyId = hex(await crypto.subtle.digest("SHA-256", spki.slice(12)));
  await E.ENROLLMENT.put(`key:${keyId}`, JSON.stringify({ orgId: ORG, siteId: site, deviceId, publicKey: b64(spki) }));
  return { pair, keyId };
}

/** The cold room's side of the link, played by the kit. Times are the reference day's; the twin's clock is set to each. */
class Device {
  ws: WebSocket | null = null;
  inbox: string[] = [];
  seq = 0;
  skew = 0; // seconds added to the device's time of day (Task 3's check); the monotonic clock never moves
  constructor(public site: string, public key: { pair: CryptoKeyPair; keyId: string }, public signer?: CryptoKeyPair) {}
  stamp(at: string) {
    const ms = Date.parse(at) + this.skew * 1000;
    return new Date(ms + 5 * 3600_000).toISOString().slice(0, 19) + "+05:00";
  }
  mono(at: string) { return 26_940_512 + (Date.parse(at) - Date.parse("2027-06-09T07:30:00+05:00")); }
  envelope(type: string, at: string, body: object) { return { type, seq: ++this.seq, taken_at: this.stamp(at), mono_ms: this.mono(at), body }; }
  reading(at: string, temp_c: number, extra: object = {}) {
    return this.envelope("reading", at, { temp_c, door: "shut", compressor: "on", fan: "on", stop: "clear", ...extra });
  }
  async next(what: string) {
    for (let i = 0; i < 200 && this.inbox.length === 0; i++) await sleep(10);
    const m = this.inbox.shift();
    expect(m, `the twin sent nothing; waited for ${what}`).toBeDefined();
    return m!;
  }
  /** Open the link at `at`: the challenge, the signed hello, the welcome. Returns the response if the twin refused. */
  async open(at: string): Promise<Response | null> {
    await twin(this.site).setClock(at);
    const res = await exports.default.fetch(new Request(`https://twin.example/link?key=${this.key.keyId}`, { headers: { Upgrade: "websocket" } }));
    if (res.status !== 101 || !res.webSocket) return res;
    this.ws = res.webSocket;
    this.ws.accept();
    this.inbox = [];
    this.ws.addEventListener("message", (e) => { this.inbox.push(String(e.data)); });
    const challenge = JSON.parse(await this.next("the challenge"));
    expect(challenge.type, "the twin's first message is a challenge").toBe("challenge");
    const nonce = challenge.body?.nonce;
    expect(typeof nonce, "the challenge carries a fresh random value, body.nonce").toBe("string");
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, (this.signer ?? this.key.pair).privateKey, new TextEncoder().encode(nonce)));
    this.send(this.envelope("hello", at, { signature: b64url(sig) }));
    return null;
  }
  async welcome() {
    const w = JSON.parse(await this.next("the welcome"));
    expect(w.type, "after a good signature the twin says welcome").toBe("welcome");
  }
  send(m: object | string) { this.ws!.send(typeof m === "string" ? m : JSON.stringify(m)); }
  /** What the device kept, oldest first. Always sent right after the welcome, even when it is empty. */
  backlog(at: string, readings: object[]) { this.send(this.envelope("backlog", at, { readings })); }
  close() { this.ws?.close(1001, "the router lost power"); this.ws = null; }
}

async function connected(site: string, at = "2027-06-09T07:30:00+05:00", deviceId = DEVICE) {
  need();
  const d = new Device(site, await enroll(site, deviceId));
  expect(await d.open(at), "an enrolled device is let in").toBeNull();
  await d.welcome();
  d.backlog(at, []);
  await until("the device online", () => twin(site).snapshot(), (s: any) => s.devices?.[deviceId]?.online === true);
  return d;
}
const cmd = (id: string, target: string, value: unknown, decided_on_revision: number, expires_at: string) =>
  ({ id, device: DEVICE, target, value, decided_on_revision, expires_at });
const refusals = (s: any) => s.audit.filter((a: any) => a.kind === "refused");

it("Task 2: the twin knows the device from its key, and is named from the company and site", async () => {
  need();
  const d = await connected("warehouse-a");
  const s = await twin("warehouse-a").snapshot();
  expect(s.name, "the twin is the Durable Object named org:<orgId>:site:<siteId> from the device's enrollment").toBe(`org:${ORG}:site:warehouse-a`);
  expect(s.devices[DEVICE], "the device is online in its site's twin").toMatchObject({ online: true });
  // A device enrolled at another site reaches that site's twin, and never this one.
  const other = await connected("warehouse-b", undefined, "blast-chiller-gateway-1");
  expect(Object.keys((await twin("warehouse-a").snapshot()).devices), "site A's twin sees only its own device").toEqual([DEVICE]);
  expect(Object.keys((await twin("warehouse-b").snapshot()).devices), "site B's device is in site B's twin, and only there").toEqual(["blast-chiller-gateway-1"]);
  expect((await twin("warehouse-b").snapshot()).name).toBe(`org:${ORG}:site:warehouse-b`);
  other.close();
  // The envelope: a reading that says which device it is, and a type the twin doesn't know, are refused and logged.
  const t = "2027-06-09T07:31:00+05:00";
  await twin("warehouse-a").setClock(t);
  d.send(d.reading(t, 3.4, { device: "lahore-cold-room-1" }));
  d.send(d.envelope("firmware_update", t, { version: "2.0" }));
  d.send(d.reading(t, 3.4));
  const after = await until("the good reading", () => twin("warehouse-a").readings(DEVICE), (r: any[]) => r.length === 1);
  expect(after.map((r: any) => Date.parse(r.taken_at)), "only the good reading is stored").toEqual([Date.parse(t)]);
  const refused = (await twin("warehouse-a").snapshot()).audit.filter((a: any) => a.kind === "message_refused").map((a: any) => a.text);
  expect(refused.some((x: string) => /device/.test(x)), `a body with a device field is refused, and the audit says why: ${refused}`).toBe(true);
  expect(refused.some((x: string) => /firmware_update/.test(x)), `a type the twin doesn't know is refused and logged, never guessed: ${refused}`).toBe(true);
  // A key nobody enrolled is turned away; an enrolled key signed by another key is never let in.
  const stranger = new Device("warehouse-a", { pair: (await enroll("warehouse-x")).pair, keyId: "0".repeat(64) });
  const turned = await stranger.open(t);
  expect(turned?.status, "a key that isn't enrolled gets no link").toBeGreaterThanOrEqual(400);
  const thief = await enroll("warehouse-c");
  const impostor = new Device("warehouse-c", thief, (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair);
  expect(await impostor.open(t), "the link opens far enough to be challenged").toBeNull();
  await sleep(100);
  expect((await twin("warehouse-c").snapshot()).devices?.[DEVICE]?.online ?? false, "a signature from the wrong key: never online").toBe(false);
  d.close();
});

it("Task 2: a ping never wakes the twin", async () => {
  const d = await connected("warehouse-ping");
  const before = (await twin("warehouse-ping").snapshot()).messages;
  expect(typeof before, "snapshot().messages counts the messages the twin woke for").toBe("number");
  for (let i = 0; i < 3; i++) {
    d.send(PING);
    expect(await d.next("a pong"), "the ping is answered").toBe(PONG);
  }
  expect((await twin("warehouse-ping").snapshot()).messages, "answered by the automatic response: the twin did not wake").toBe(before);
  d.close();
});

it("Task 2: the twin refuses, each time with its reason", async () => {
  const site = "warehouse-refuse";
  const d = await connected(site);
  const T = twin(site);
  let t = "2027-06-09T11:20:00+05:00";
  await T.setClock(t);
  d.send(d.reading(t, 5.1, { compressor: "full" }));
  await until("the 11:20 reading", () => T.readings(DEVICE), (r: any[]) => r.length === 1);
  let rev = (await T.snapshot()).revision;
  // Expired.
  t = "2027-06-09T11:30:00+05:00";
  await T.setClock(t);
  let r = await T.command(cmd("kit-expired", "fan", "high", rev, "2027-06-09T11:29:59+05:00"));
  expect(r, "a command whose expiry has passed is refused").toMatchObject({ accepted: false });
  expect(r.reason).toMatch(/expire/i);
  // Outside the reference file's limits: 11:31:04, compressor off at 5.6 °C.
  d.send(d.reading("2027-06-09T11:31:00+05:00", 5.6, { compressor: "full" }));
  await until("the 11:31 reading", () => T.readings(DEVICE), (x: any[]) => x.length === 2);
  t = "2027-06-09T11:31:04+05:00";
  await T.setClock(t);
  rev = (await T.snapshot()).revision;
  r = await T.command(cmd("kit-1131-off", "compressor", "off", rev, "2027-06-09T11:32:04+05:00"));
  expect(r, "compressor off at 5.6 °C is outside the reference file's limit").toMatchObject({ accepted: false });
  expect(r.reason, "the reason names the reported value and the limit").toMatch(/5\.6[\s\S]*5\.0|5\.0[\s\S]*5\.6/);
  r = await T.command(cmd("kit-setpoint-6", "setpoint_c", 6.0, rev, "2027-06-09T11:32:04+05:00"));
  expect(r, "setpoint 6.0 °C is outside 2.0 to 5.0 °C").toMatchObject({ accepted: false });
  expect(r.reason).toMatch(/5\.0/);
  // Decided on an old revision: bring the twin to revision 18 with accepted commands, then send one decided on 17.
  let value = "low";
  while ((rev = (await T.snapshot()).revision) < 18) {
    value = value === "low" ? "high" : "low";
    const ok = await T.command(cmd(`kit-fan-${rev}`, "fan", value, rev, "2027-06-09T11:32:04+05:00"));
    expect(ok, `fan ${value}, decided on the current revision ${rev}, is accepted`).toMatchObject({ accepted: true, revision: rev + 1 });
  }
  expect(rev, "the kit brought the twin to revision 18").toBe(18);
  r = await T.command(cmd("kit-rev-17", "setpoint_c", 3.0, 17, "2027-06-09T11:32:04+05:00"));
  expect(r, "a command decided on revision 17 when the twin is at 18 is refused").toMatchObject({ accepted: false });
  const line = refusals(await T.snapshot()).at(-1);
  expect(line?.text, "the audit line names both revisions").toMatch(/17[\s\S]*18|18[\s\S]*17/);
  expect((await T.snapshot()).devices[DEVICE].desired?.setpoint_c?.value, "a refused command changes no desired state").not.toBe(3.0);
  // The stop, latched by the device.
  t = "2027-06-09T15:00:07+05:00";
  await T.setClock(t);
  d.send(d.envelope("state", t, { door: "shut", compressor: "on", fan: "off", stop: "latched" }));
  await until("the stop", () => T.snapshot(), (s: any) => s.devices[DEVICE].reported?.stop === "latched");
  t = "2027-06-09T15:20:45+05:00";
  await T.setClock(t);
  rev = (await T.snapshot()).revision;
  r = await T.command(cmd("kit-1520-fan", "fan", "high", rev, "2027-06-09T15:21:45+05:00"));
  expect(r, "while the stop is latched").toMatchObject({ accepted: false });
  expect(r.reason).toMatch(/stop/i);
  // Offline.
  d.close();
  await until("the device offline", () => T.snapshot(), (s: any) => s.devices[DEVICE].online === false);
  rev = (await T.snapshot()).revision;
  r = await T.command(cmd("kit-offline", "fan", "low", rev, "2027-06-09T15:22:00+05:00"));
  expect(r, "for an offline device").toMatchObject({ accepted: false });
  expect(r.reason).toMatch(/offline/i);
  expect(refusals(await T.snapshot()).length, "every refusal is in the audit").toBeGreaterThanOrEqual(6);
});

/** Run fixtures/gap.jsonl through the twin, playing the device. Returns what happened. */
async function runGap(site: string, skew = 0) {
  need();
  const T = twin(site);
  const d = new Device(site, await enroll(site));
  d.skew = skew;
  let down = false;
  const kept: any[] = [];
  const results: Record<string, any> = {};
  const revisions: Record<string, number> = {};
  let first = true;
  for (const e of gap) {
    if (first) {
      expect(await d.open(e.at), "the device connects at 13:55").toBeNull();
      await d.welcome();
      d.backlog(e.at, []);
      await until("online", () => T.snapshot(), (s: any) => s.devices?.[DEVICE]?.online === true);
      first = false;
    }
    await T.setClock(e.at);
    if (e.type === "reading") {
      const m = d.reading(e.at, e.celsius);
      if (down) kept.push(m);
      else { d.send(m); await until(`the ${e.at.slice(11, 16)} reading`, () => T.readings(DEVICE), (r: any[]) => r.some((x) => Date.parse(x.taken_at) === Date.parse(m.taken_at))); }
    } else if (e.type === "router" && e.power === "off") {
      down = true; // the device can send nothing now; the twin hasn't noticed
    } else if (e.type === "twin" && e.event === "link_closed") {
      d.close();
      await until("the twin to see the link close", () => T.snapshot(), (s: any) => s.devices[DEVICE].online === false);
    } else if (e.type === "worker_command") {
      revisions[e.id] = (await T.snapshot()).revision;
      results[e.id] = await T.command(cmd(e.id, e.target, e.value, e.decided_on_revision, e.expires_at));
    } else if (e.type === "router" && e.power === "on") {
      down = false;
      revisions.before = (await T.snapshot()).revision;
      expect(await d.open(e.at), "the device reconnects at 14:10:22").toBeNull();
      await d.welcome();
      d.backlog(e.at, kept);
      await until("the reconnect to be reconciled", () => T.snapshot(), (s: any) => s.devices[DEVICE].online === true && s.revision > revisions.before);
      revisions.after = (await T.snapshot()).revision;
    }
  }
  await sleep(50);
  return { T, d, kept, results, revisions, inbox: [...d.inbox] };
}

it("Task 3: the gap, reconciled, and sent again", async () => {
  const { T, d, kept, results, revisions, inbox } = await runGap("warehouse-gap");
  expect(results["cmd-1400-setpoint"], "14:00:30: the twin still thinks the link is up, and accepts the setpoint").toMatchObject({ accepted: true });
  expect(results["cmd-1403-fan"], "14:03:12: fan to low, refused at once").toMatchObject({ accepted: false });
  expect(results["cmd-1403-fan"].reason, "... because the device is offline, since 14:00:41").toMatch(/offline[\s\S]*14:00:41/i);
  const readings = await T.readings(DEVICE);
  const inGap = readings.filter((r: any) => Date.parse(r.taken_at) >= Date.parse("2027-06-09T14:00:00+05:00") && Date.parse(r.taken_at) <= Date.parse("2027-06-09T14:09:00+05:00"));
  expect(inGap.map((r: any) => Date.parse(r.taken_at)), "ten readings stored at 14:00 to 14:09, in their own minutes, once each")
    .toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => Date.parse(`2027-06-09T14:0${m}:00+05:00`)));
  expect(readings.length, "every reading of the fixture, once").toBe(21);
  const s = await T.snapshot();
  const gaps = s.audit.filter((a: any) => a.kind === "gap");
  expect(gaps.length, "the audit has one gap").toBe(1);
  expect([Date.parse(gaps[0].from), Date.parse(gaps[0].to)], "from 14:00:41 to 14:10:22").toEqual([Date.parse("2027-06-09T14:00:41+05:00"), Date.parse("2027-06-09T14:10:22+05:00")]);
  expect(revisions.after, "the revision rose once at the reconnect").toBe(revisions.before + 1);
  expect(s.revision, "... and not again for readings that changed nothing").toBe(revisions.after);
  expect(s.devices[DEVICE].desired?.setpoint_c, "the 14:00:30 setpoint expired during the gap: marked expired, not retried").toMatchObject({ value: 3.5, status: "expired" });
  expect(s.audit.some((a: any) => a.kind === "expired" && /cmd-1400-setpoint/.test(a.text)), "the expiry is in the audit").toBe(true);
  expect(s.devices[DEVICE].desired?.fan, "nothing was queued for 14:03").toBeUndefined();
  expect(inbox.filter((m) => /"command"/.test(m)), "after the reconnect, no command reaches the device").toEqual([]);
  expect(results["cmd-1410-setpoint"], "14:10:30: decided on the revision from before the gap").toMatchObject({ accepted: false });
  expect(results["cmd-1410-setpoint"].reason, "... refused, naming both revisions").toContain(String(revisions.after));
  expect(results["cmd-1410-setpoint"].reason).toContain(String(revisions.before));
  // Send the same ten readings again: nothing changes.
  const again = await (async () => {
    d.backlog("2027-06-09T14:15:30+05:00", kept.slice(0, 10));
    await sleep(200);
    return { s: await T.snapshot(), r: await T.readings(DEVICE) };
  })();
  expect(again.r.length, "sent again: still stored once each").toBe(21);
  expect(again.s.revision, "sent again: no new revision").toBe(s.revision);
  expect(again.s.audit.filter((a: any) => a.kind === "gap").length, "sent again: still one gap").toBe(1);
  d.close();
});

it("Task 3: with the device's time of day an hour out, no command passes that shouldn't", async () => {
  const { results, T } = await runGap("warehouse-skew", -3600);
  expect(results["cmd-1400-setpoint"]).toMatchObject({ accepted: true });
  expect(results["cmd-1403-fan"], "14:03:12: still refused as offline").toMatchObject({ accepted: false });
  expect(results["cmd-1410-setpoint"], "14:10:30: still refused as stale").toMatchObject({ accepted: false });
  expect((await T.snapshot()).devices[DEVICE].desired?.setpoint_c?.status, "the 14:00:30 setpoint still expired").toBe("expired");
});
