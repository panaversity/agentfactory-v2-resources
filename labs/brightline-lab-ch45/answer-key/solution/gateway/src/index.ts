// Lab 45: the gateway (45.1 and 45.2). A TypeScript program on the site's small computer (here, your laptop). It
// passes messages and runs drivers; it never decides, never hides a device from the twin, never trusts a device it
// hasn't enrolled, and never keeps or runs an expired command.
//
// - brokerConfig: the three files Mosquitto reads: TLS on its only listener, no anonymous client, a password per
//   board (stored only as its hash), and topic rules that let each board publish only on its own reading topic and
//   hear only its own command topic. Only the gateway may publish a command.
// - createGateway: listens to the boards through the broker and to the tags through the Bluetooth scanner (each
//   tag's code checked with the key Kamran enrolled it with), runs the blast chiller's driver from Lab 42, and holds
//   the site's one link to the twin, signing every batch with its own key. Every reading goes through the store on
//   disk (store.ts) and on to the twin, oldest first; a reading is deleted only when the twin answers for it.
import { createHmac, pbkdf2Sync, randomBytes, sign, timingSafeEqual, type KeyObject } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { blastChiller } from "../../src/devices/blast-chiller/index";
import { createFleet, page } from "./fleet";
import { openStore, type Stored } from "./store";

type SiteDevice = { id: string; kind: string; via: string; area: string; firmware?: string };
type Broker = { connect(user: string, password: string): { publish(topic: string, message: string): boolean; subscribe(filter: string, handler: (topic: string, message: string) => void): void } };

/** Readings a batch: about 30 KB at 150 bytes each. */
const BATCH = 200;
const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A password as Mosquitto 2 keeps it: $7$, PBKDF2-SHA512, 101 iterations, a 12-byte salt. Never the password. */
export function mosquittoHash(password: string) {
  const salt = randomBytes(12);
  return `$7$101$${salt.toString("base64")}$${pbkdf2Sync(password, salt, 101, 64, "sha512").toString("base64")}`;
}

export function brokerConfig({ site, devices, passwords }: { site: string; devices: SiteDevice[]; passwords: Record<string, string> }) {
  const boards = devices.filter((d) => d.via === "mqtt").map((d) => d.id);
  const missing = [...boards, "gateway"].filter((u) => !passwords[u]);
  if (missing.length) throw new Error(`no password for ${missing.join(", ")}: every board on the broker has its own`);
  const conf = [
    "# Mosquitto on the gateway (Lab 45). One listener, TLS only; no anonymous client; a password per board; topic rules.",
    "per_listener_settings false",
    "listener 8883",
    "cafile /etc/mosquitto/certs/site-ca.pem",
    "certfile /etc/mosquitto/certs/gateway.pem",
    "keyfile /etc/mosquitto/certs/gateway.key",
    "tls_version tlsv1.2",
    "allow_anonymous false",
    "password_file /etc/mosquitto/passwd",
    "acl_file /etc/mosquitto/acl",
    "",
  ].join("\n");
  const passwd = [...boards, "gateway"].map((u) => `${u}:${mosquittoHash(passwords[u])}`).join("\n") + "\n";
  const acl = [
    `# Each board publishes only on its own reading topic and hears only its own command topic (%u is its user name).`,
    `pattern write site/${site}/dev/%u/reading`,
    `pattern read site/${site}/dev/%u/cmd`,
    `# The gateway hears every board's readings and is the only one that may send a command.`,
    `user gateway`,
    `topic read site/${site}/dev/+/reading`,
    `topic write site/${site}/dev/+/cmd`,
    "",
  ].join("\n");
  return { conf, passwd, acl };
}

export function createGateway(o: {
  site: string; dir: string; devices: SiteDevice[]; broker: Broker; password: string;
  tagKey: (tag: string) => Buffer | null; key: KeyObject;
  twin: { send(envelope: { gateway: string; body: string; signature: string }): Promise<{ confirmed: string[]; refused?: { id: string }[] }> };
  chillerFolder?: string; ask: (person: string, request: any) => void; now: () => number; maxReadings?: number;
}) {
  mkdirSync(o.dir, { recursive: true });
  const store = openStore(join(o.dir, "store.db"), { maxReadings: o.maxReadings });
  const byId = new Map(o.devices.map((d) => [d.id, d]));
  const fleet = createFleet(o.devices);
  const name = `${o.site}-gateway-1`;
  let buffer: Stored[] = [];        // this minute's readings, written to the store in one batch at the minute's end
  let client: ReturnType<Broker["connect"]> | null = null;
  const chiller = o.chillerFolder ? blastChiller({ folder: o.chillerFolder, now: o.now }) : null;
  let lastChiller = "";
  const hhmm = (iso: string) => iso.slice(11, 16);

  const keep = (r: Stored, values: Record<string, any>) => {
    buffer.push(r);
    fleet.saw(r.device, r.at, values);
  };

  /** A board's message, from the broker. The broker already checked who sent it and on which topic. */
  const onMessage = (topic: string, message: string) => {
    const device = topic.split("/")[3];
    const d = byId.get(device);
    if (!d || d.via !== "mqtt") return;
    let m: any, p: any;
    try { m = JSON.parse(message); p = JSON.parse(m.payload); } catch { return; }
    if (p?.device !== device || typeof p.at !== "string" || typeof m.signature !== "string") return;  // not what its topic says
    // The payload and the board's own signature go to the twin unchanged: the twin checks the board's key itself.
    keep({ id: `${device}@${p.at}`, device, via: "mqtt", at: p.at, routine: !p.alarm && !p.fault, data: { payload: m.payload, signature: m.signature } }, p);
  };

  /** Send what the store holds, oldest first, in signed batches; delete only what the twin answers for. */
  const forward = async () => {
    for (;;) {
      const { readings, gaps } = store.oldest(BATCH);
      if (!readings.length && !gaps.length) return;
      const body = JSON.stringify({ gateway: name, readings: readings.map(({ routine: _r, ...r }) => r), gaps });
      let answer;
      try {
        answer = await o.twin.send({ gateway: name, body, signature: b64url(sign(null, Buffer.from(body), o.key)) });
      } catch {
        return;   // the link is down, or dropped before the twin's answer: keep everything, and try again next minute
      }
      const done = [...(answer.confirmed ?? []), ...(answer.refused ?? []).map((r) => r.id)];
      if (!done.length) return;
      store.remove(done);
    }
  };

  return {
    async start() {
      client = o.broker.connect("gateway", o.password);
      client.subscribe(`site/${o.site}/dev/+/reading`, onMessage);
    },

    /** What the Bluetooth scanner heard. An unknown tag is never trusted or stored: a person decides. */
    heard(b: { at: string; tag: string; celsius: number; battery_pct: number; fw?: string; seq: number; code: string }) {
      const d = byId.get(b.tag);
      if (!d || d.via !== "ble") {
        if (store.ask(b.tag, b.at))
          o.ask("kamran", { kind: "enrol", device: b.tag, first_heard: b.at,
            text: `A Bluetooth tag the site doesn't know, ${b.tag}, has been broadcasting since ${hhmm(b.at)}. Enrol it, or ignore it? Nothing from it is kept until it is enrolled.` });
        return;
      }
      const key = o.tagKey(b.tag);
      if (!key || typeof b.code !== "string") return;
      const want = createHmac("sha256", key).update(`${b.tag}|${b.at}|${Number(b.celsius).toFixed(1)}|${b.battery_pct}|${b.seq}`).digest().subarray(0, 8);
      const got = Buffer.from(b.code, "hex");
      if (got.length !== 8 || !timingSafeEqual(got, want)) return;   // not made with this tag's key: not forwarded
      keep({ id: `${b.tag}@${b.at}`, device: b.tag, via: "ble", at: b.at, routine: true, data: b }, b);
    },

    /** The end of each minute: read the chiller, write the minute's batch, and forward what the store holds. */
    async tick() {
      if (chiller) {
        const r = await chiller.read();
        if (r.at && r.at !== lastChiller) {
          lastChiller = r.at;
          keep({ id: `blast-chiller-1@${r.at}`, device: "blast-chiller-1", via: "driver", at: r.at, routine: !r.values?.alarm?.value, data: r.values }, r.values);
        }
      }
      await forward();          // what was kept through an outage goes first
      const batch = buffer;
      buffer = [];
      store.write(batch);
      await forward();
    },

    /** A command from the twin for one device. Sent now or refused now: never stored, never run late. */
    async command(cmd: { id: string; device: string; value: unknown; expires_at: string }) {
      const d = byId.get(cmd.device);
      if (!d) return { status: "refused", reason: `${cmd.device} is not enrolled on this site` };
      if (d.via !== "mqtt") return { status: "refused", reason: `${cmd.device} takes no command through the gateway` };
      const expires = Date.parse(cmd.expires_at);
      if (!(expires > o.now())) return { status: "refused", reason: `expired at ${cmd.expires_at}: not sent, and not kept` };
      const ok = client?.publish(`site/${o.site}/dev/${cmd.device}/cmd`, JSON.stringify({ id: cmd.id, value: cmd.value, expires_at: cmd.expires_at }));
      return ok ? { status: "delivered" } : { status: "refused", reason: "the broker refused it" };
    },

    pending: () => store.pending().map(({ id, device, at }) => ({ id, device, at })),
    dropped: () => store.dropped(),
    fleet: () => fleet.rows(o.now()),
    fleetPage: () => page(fleet.rows(o.now()), o.now()),
    close: () => store.close(),
  };
}
