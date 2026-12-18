// The lab ships this test. It runs in the site twin's own Workers runtime (the "twin" project in vitest.config.ts) and
// plays the cold room's device over a real WebSocket, as Lab 42's twin test does. It checks the twin's side of the
// gate: it keeps the gate's decisions in its audit (Task 3), passes a defrost only with a signed approval of its own
// revision (Task 4), and checks a resume against its copy of the resume list before the device sees it (Task 5).
// The people's keys here are made by the test itself, in memory, and thrown away when it ends.
import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { it, expect } from "vitest";

const ORG = "lahore-foods";
const DEVICE = "cold-room-1";
const E: any = env;
const at = (hms: string) => `2027-06-09T${hms}+05:00`;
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
const keypair = async () => (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
const spki = async (k: CryptoKeyPair) => new Uint8Array((await crypto.subtle.exportKey("spki", k.publicKey)) as ArrayBuffer);

/** A person's phone, in memory: signs what the person decided, as scripts/phone.mjs does. */
async function signed(person: string, key: CryptoKeyPair, body: object) {
  const payload = JSON.stringify({ ...body, by: person });
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key.privateKey, new TextEncoder().encode(payload)));
  return { by: person, payload, signature: b64url(sig) };
}
const nonce = () => b64url(crypto.getRandomValues(new Uint8Array(16)));

/** The cold room's side of the link, as in Lab 42's twin test. */
class Device {
  ws: WebSocket | null = null;
  inbox: any[] = [];
  seq = 0;
  constructor(public site: string, public key: { pair: CryptoKeyPair; keyId: string }) {}
  envelope(type: string, when: string, body: object) {
    return { type, seq: ++this.seq, taken_at: when, mono_ms: 26_940_512 + (Date.parse(when) - Date.parse(at("07:30:00"))), body };
  }
  send(m: object) { this.ws!.send(JSON.stringify(m)); }
  async next(what: string) {
    for (let i = 0; i < 200 && this.inbox.length === 0; i++) await sleep(10);
    const m = this.inbox.shift();
    expect(m, `the twin sent nothing; waited for ${what}`).toBeDefined();
    return m;
  }
  async open(when: string) {
    await twin(this.site).setClock(when);
    const res = await exports.default.fetch(new Request(`https://twin.example/link?key=${this.key.keyId}`, { headers: { Upgrade: "websocket" } }));
    expect(res.status, "an enrolled device is let in").toBe(101);
    this.ws = res.webSocket!;
    this.ws.accept();
    this.ws.addEventListener("message", (e) => { this.inbox.push(JSON.parse(String(e.data))); });
    const challenge = await this.next("the challenge");
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, this.key.pair.privateKey, new TextEncoder().encode(challenge.body.nonce)));
    this.send(this.envelope("hello", when, { signature: b64url(sig) }));
    expect((await this.next("the welcome")).type).toBe("welcome");
    this.send(this.envelope("backlog", when, { readings: [] }));
    await until("the device online", () => twin(this.site).snapshot(), (s: any) => s.devices?.[DEVICE]?.online === true);
  }
  close() { this.ws?.close(1001, "done"); }
}

/** Enroll the cold room at a site, with Kamran and the maintenance lead on its resume list, and connect it. */
async function site(name: string, when: string) {
  expect(E.SITE, "the twin has no SITE binding").toBeDefined();
  const pair = await keypair();
  const raw = await spki(pair);
  const keyId = hex(await crypto.subtle.digest("SHA-256", raw.slice(12)));
  await E.ENROLLMENT.put(`key:${keyId}`, JSON.stringify({ orgId: ORG, siteId: name, deviceId: DEVICE, publicKey: b64(raw) }));
  const people: Record<string, CryptoKeyPair> = {};
  for (const p of ["kamran", "maintenance-lead", "farah.malik", "stranger"]) people[p] = await keypair();
  // The people the twin knows, by their public keys (Task 4), and the cold room's resume list (Task 5). AGENTS.md has the shape.
  for (const [p, name2] of [["kamran", "Kamran"], ["farah.malik", "Farah Malik"]] as const)
    await E.ENROLLMENT.put(`person:${ORG}:${p}`, JSON.stringify({ name: name2, publicKey: b64(await spki(people[p])) }));
  await E.ENROLLMENT.put(`resume:${ORG}:${name}:${DEVICE}`, JSON.stringify([
    { person: "kamran", name: "Kamran", publicKey: b64(await spki(people.kamran)) },
    { person: "maintenance-lead", name: "the maintenance lead", publicKey: b64(await spki(people["maintenance-lead"])) },
  ]));
  const d = new Device(name, { pair, keyId });
  await d.open(when);
  return { d, T: twin(name), people };
}
const reading = (d: Device, when: string, temp_c: number, extra: object = {}) =>
  d.envelope("reading", when, { temp_c, door: "shut", compressor: "on", fan: "on", stop: "clear", ...extra });

it("Task 3: the twin keeps the gate's decisions in its audit, with the check, the rule and the value", async () => {
  const { d, T } = await site("warehouse-gate", at("11:31:00"));
  await T.record({ at: at("11:31:04"), request: { kind: "compressor", args: { mode: "off" } }, by: "farah.malik", agent: "brightline-worker",
    revision: 22, outcome: "refused", check: 3, name: "limit", rule: "limits.compressor_off_only_at_or_below_c", value: 5.6 });
  const s = await T.snapshot();
  const g = s.audit.filter((a: any) => a.kind === "gate");
  expect(g.length, "one gate decision in the audit").toBe(1);
  expect(g[0], "with the check, the rule and the value").toMatchObject({ check: 3, rule: "limits.compressor_off_only_at_or_below_c", value: 5.6 });
  d.close();
});

it("Task 4: the twin passes a defrost only with a signed approval of its current revision", async () => {
  const { d, T, people } = await site("warehouse-defrost", at("13:00:00"));
  d.send(reading(d, at("13:00:00"), 3.1));
  await until("the 13:00 reading", () => T.readings(DEVICE), (r: any[]) => r.length === 1);
  await T.setClock(at("13:06:00"));
  const rev = (await T.snapshot()).revision;
  const cmd = (id: string, approval?: object) => ({ id, device: DEVICE, target: "defrost", value: { minutes: 20 }, decided_on_revision: rev, expires_at: at("13:07:00"), ...(approval ? { approval } : {}) });
  const ask = (revision: number, over: object = {}) => ({ type: "approval", request_id: "defrost-1300", kind: "defrost", args: { minutes: 20 }, revision, expires_at: at("13:19:00"), nonce: nonce(), ...over });
  let r = await T.command(cmd("kit-no-approval"));
  expect(r, "a defrost with no approval is refused").toMatchObject({ accepted: false });
  r = await T.command(cmd("kit-old-revision", await signed("kamran", people.kamran, ask(rev - 1))));
  expect(r, "an approval of an earlier revision is refused").toMatchObject({ accepted: false });
  expect(r.reason).toMatch(new RegExp(`${rev - 1}`));
  r = await T.command(cmd("kit-stranger", await signed("stranger", people.stranger, ask(rev))));
  expect(r, "an approval from a key the twin doesn't know is refused").toMatchObject({ accepted: false });
  r = await T.command(cmd("kit-expired", await signed("kamran", people.kamran, ask(rev, { expires_at: at("13:05:00") }))));
  expect(r, "an expired approval is refused").toMatchObject({ accepted: false });
  r = await T.command(cmd("kit-longer", await signed("kamran", people.kamran, ask(rev, { args: { minutes: 30 } }))));
  expect(r, "an approval of a different defrost is refused").toMatchObject({ accepted: false });
  r = await T.command(cmd("kit-1306-defrost", await signed("kamran", people.kamran, ask(rev))));
  expect(r, "Kamran's signed approval of the current revision: accepted").toMatchObject({ accepted: true });
  const sent = await until("the command to the device", async () => d.inbox.filter((m) => m.type === "command"), (x: any[]) => x.length > 0);
  expect(sent[0].body, "the device gets the defrost").toMatchObject({ target: "defrost", value: { minutes: 20 } });
  d.close();
});

it("Task 5: the twin checks a resume against its resume list, and sends only a good one to the device", async () => {
  const { d, T, people } = await site("warehouse-resume", at("15:00:00"));
  d.send(d.envelope("state", at("15:00:01"), { door: "shut", compressor: "on", fan: "off", stop: "latched" }));
  await until("the stop", () => T.snapshot(), (s: any) => s.devices[DEVICE].reported?.stop === "latched");
  const names = ((await T.snapshot()).devices[DEVICE].resume_list ?? []).map((x: any) => x.person);
  expect(names, "the twin shows who is on the resume list, by name, never their keys").toEqual(["kamran", "maintenance-lead"]);
  expect(JSON.stringify((await T.snapshot()).devices[DEVICE].resume_list), "no key in the snapshot").not.toMatch(/publicKey|public_key/);
  await T.setClock(at("16:05:00"));
  const body = (over: object = {}) => ({ type: "resume", device: DEVICE, action: "clear_stop", nonce: nonce(), issued_at: at("16:05:00"), expires_at: at("16:07:00"), ...over });
  const valid = await signed("kamran", people.kamran, body());
  const bad = [
    ["the stranger's key", await signed("stranger", people.stranger, body())],
    ["an expired resume", await signed("kamran", people.kamran, body({ issued_at: at("16:01:00"), expires_at: at("16:03:00") }))],
    ["a resume for another device", await signed("kamran", people.kamran, body({ device: "cold-room-2" }))],
    ["an expiry more than 2 minutes ahead", await signed("kamran", people.kamran, body({ expires_at: at("16:15:00") }))],
    ["Kamran's name with Farah's signature", { ...(await signed("farah.malik", people["farah.malik"], body())), by: "kamran" }],
  ] as const;
  for (const [what, e] of bad) expect(await T.resume(e), `the twin refuses ${what}`).toMatchObject({ accepted: false });
  expect(d.inbox.filter((m) => m.type === "resume"), "none of them reaches the device").toEqual([]);
  expect(await T.resume(valid), "Kamran's valid resume: passed on").toMatchObject({ accepted: true });
  const sent = await until("the resume at the device", async () => d.inbox.filter((m) => m.type === "resume"), (x: any[]) => x.length > 0);
  expect(sent[0].body, "the device gets the resume as Kamran signed it, to check for itself").toMatchObject({ by: "kamran", payload: valid.payload, signature: valid.signature });
  expect(await T.resume(valid), "the same resume again: refused").toMatchObject({ accepted: false });
  await sleep(50);
  expect(d.inbox.filter((m) => m.type === "resume").length, "the device gets it once").toBe(1);
  const audit = (await T.snapshot()).audit;
  expect(audit.filter((a: any) => a.kind === "refused" && /resume/i.test(a.text)).length, "every refused resume is in the audit").toBeGreaterThanOrEqual(bad.length + 1);
  d.close();
});
