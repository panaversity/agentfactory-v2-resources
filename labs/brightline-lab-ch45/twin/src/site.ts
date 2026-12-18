// The site twin (Lab 42, Task 2 and Task 3, from 42.2 and 42.3): one Durable Object per site, named
// org:<orgId>:site:<siteId> by the Worker from the device's enrollment. It keeps each device's reported and desired
// state, a revision that rises on every change, online or offline, the readings with their own times, and an audit
// of every command, refusal and gap. Most of what it does is say no, quickly, with a reason.
//
// It uses the WebSocket Hibernation API: the links stay open while it sleeps, and the device's 20-second ping is
// answered by an automatic response, so a ping never wakes it. Nothing is kept in memory between messages: what a
// link needs is in its attachment, and everything else is in SQLite.
//
// Lab 43 adds the twin's side of the gate (43.2 and 43.3): record(), which keeps each of the gate's decisions in the
// audit; a defrost (or anything the reference file marks needs_approval) passes only with a person's signed approval
// of this revision; and resume(), which checks a signed resume against the twin's copy of the resume list before it
// goes on to the device, which checks it again. The twin verifies signatures; it holds no key that could make one.
import { DurableObject } from "cloudflare:workers";
import { z } from "zod";
import reference from "../../device/cold-room.reference.yaml";
import { BacklogBody, DEVICE_TYPES, Envelope, HelloBody, PING, PONG, ReadingBody, StateBody, problem } from "./envelope";
import { checkLimits, limitsFromReference } from "./limits";
import { ApprovalBody, RESUME_MAX_LIFE_MS, ResumeBody, Signed, verify } from "./evidence";

const LIMITS = limitsFromReference(reference);
const CLOCK_SLACK_MS = 120_000; // a reading more than two minutes ahead of the twin is "in the future"

const Command = z.object({
  id: z.string().min(1),
  device: z.string().min(1),
  target: z.string().min(1),
  value: z.unknown(),
  decided_on_revision: z.number().int().nonnegative(),
  expires_at: z.iso.datetime({ offset: true }),
  approved_by: z.string().optional(),
  approval: Signed.optional(), // Lab 43: a person's signed approval, for a change that needs one
});
export type Command = z.infer<typeof Command>;
export type CommandResult = { accepted: boolean; reason?: string; revision: number };

/** What each link remembers, across hibernation. */
type Link = { device: string; publicKey: string; nonce: string; verified: boolean; reconciling: boolean; clockNoted: boolean };
type DeviceRow = { device: string; online: number; offline_since: number | null; reported: string | null; last_seq: number; last_seen: number | null; last_mono: number | null; tz: string; opened_at: number | null };
type Reported = { taken_at: string; temp_c?: number; door: string; compressor: string; fan: string; stop: string };

const b64urlBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** The same value, written the same way, whatever order its keys came in. */
const canonical = (v: unknown): string =>
  v && typeof v === "object" && !Array.isArray(v)
    ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as any)[k])}`).join(",")}}`
    : JSON.stringify(v);
/** A phone's clock may run a little ahead of the twin's. */
const PHONE_SKEW_MS = 30_000;
type Listed = { person: string; name: string; publicKey: string };
const discrete = (r: Partial<Reported> | null) => (r ? JSON.stringify([r.door, r.compressor, r.fan, r.stop]) : null);

/** The offset a time is written in, "Z" or "+05:00"; null if it has none the twin can read. */
export function offsetOf(t: string): string | null {
  return t.match(/(Z|[+-]\d\d:\d\d)$/)?.[1] ?? null;
}

/** "+05:00" -> minutes. */
function minutes(tz: string) {
  const m = tz.match(/^([+-])(\d\d):(\d\d)$/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

export class SiteTwin extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS devices (device TEXT PRIMARY KEY, online INTEGER NOT NULL, offline_since INTEGER,
      reported TEXT, last_seq INTEGER NOT NULL, last_seen INTEGER, last_mono INTEGER, tz TEXT NOT NULL, opened_at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS desired (device TEXT, target TEXT, value TEXT, command_id TEXT, revision INTEGER,
      expires_at INTEGER, status TEXT, PRIMARY KEY (device, target))`);
    // Readings are keyed by device and the time the device took them: a reading sent twice is stored once.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS readings (device TEXT, taken_at INTEGER, taken_at_text TEXT, mono_ms INTEGER,
      body TEXT, received_at INTEGER, PRIMARY KEY (device, taken_at))`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, kind TEXT, device TEXT, text TEXT, data TEXT)`);
    // Lab 43: the random value of every approval and resume the twin has let through, so none is used twice.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS used (nonce TEXT PRIMARY KEY, kind TEXT, at INTEGER)`);
    // The ping is answered by the runtime, without waking this object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  // ---- small helpers over SQLite ----

  private meta(k: string): string | null {
    return (this.sql.exec(`SELECT v FROM meta WHERE k = ?`, k).toArray()[0]?.v as string) ?? null;
  }
  private setMeta(k: string, v: string | number) {
    this.sql.exec(`INSERT OR REPLACE INTO meta VALUES (?, ?)`, k, String(v));
  }
  private now(): number {
    const t = this.env.TWIN_TEST_CLOCK === "on" ? this.meta("clock") : null;
    return t ? Number(t) : Date.now();
  }
  private get revision(): number {
    return Number(this.meta("revision") ?? 0);
  }
  /** The revision rises on every change, and remembers why, so a stale command's refusal can say. */
  private raise(why: string) {
    this.setMeta("revision", this.revision + 1);
    this.setMeta("revision_why", `${why} at ${this.local(this.now()).slice(11, 19)}`);
  }
  private row(device: string): DeviceRow | null {
    return (this.sql.exec(`SELECT * FROM devices WHERE device = ?`, device).toArray()[0] as unknown as DeviceRow) ?? null;
  }
  private tz(device?: string): string {
    return (device ? this.row(device)?.tz : null) ?? this.meta("tz") ?? "Z";
  }
  /** A time in the site's own offset, taken from the device's readings: "2027-06-09T14:00:41+05:00". */
  private local(ms: number, device?: string): string {
    const tz = this.tz(device);
    return new Date(ms + minutes(tz) * 60_000).toISOString().slice(0, 19) + (tz === "Z" ? "Z" : tz);
  }
  private audit(kind: string, device: string | null, text: string, data: object = {}) {
    this.sql.exec(`INSERT INTO audit (at, kind, device, text, data) VALUES (?, ?, ?, ?, ?)`, this.now(), kind, device, text, JSON.stringify(data));
  }
  private links(device: string): WebSocket[] {
    return this.ctx.getWebSockets(device).filter((ws) => (ws.deserializeAttachment() as Link)?.verified);
  }

  // ---- the device's link ----

  async fetch(request: Request): Promise<Response> {
    const name = request.headers.get("x-twin-name");
    const device = request.headers.get("x-twin-device");
    const publicKey = request.headers.get("x-twin-key");
    if (!name || !device || !publicKey) return new Response("the twin is reached through its Worker", { status: 400 });
    const known = this.meta("name");
    // A link meant for another site's twin: the caller's mistake, not this twin's, so a 409 that says which.
    if (known && known !== name) return new Response(`wrong twin: this is ${known}, not ${name}`, { status: 409 });
    this.setMeta("name", name);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const nonce = b64url(crypto.getRandomValues(new Uint8Array(32)));
    this.ctx.acceptWebSocket(server, [device]);
    server.serializeAttachment({ device, publicKey, nonce, verified: false, reconciling: false, clockNoted: false } satisfies Link);
    server.send(JSON.stringify(this.envelope("challenge", { nonce }, device)));
    return new Response(null, { status: 101, webSocket: client });
  }

  private envelope(type: string, body: object, device?: string) {
    const seq = Number(this.meta("seq") ?? 0) + 1;
    this.setMeta("seq", seq);
    return { type, seq, taken_at: this.local(this.now(), device), mono_ms: Math.max(0, this.now() - Number(this.meta("born") ?? this.now())), body };
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    this.setMeta("messages", Number(this.meta("messages") ?? 0) + 1);
    if (!this.meta("born")) this.setMeta("born", this.now());
    const link = ws.deserializeAttachment() as Link;
    const refuse = (text: string, close = false) => {
      this.audit("message_refused", link.device, text);
      if (close) ws.close(1008, text.slice(0, 120));
    };
    let parsed: unknown;
    try { parsed = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message)); } catch { return refuse("not JSON", !link.verified); }
    const env = Envelope.safeParse(parsed);
    if (!env.success) return refuse(`not in the envelope: ${problem(env.error)}`, !link.verified);
    const m = env.data;
    // One line each time the twin wakes. A ping never shows here: the runtime answers it (npm run twin, Task 2).
    console.log(`twin woke: ${m.type} seq ${m.seq} from ${link.device}`);
    if (!(DEVICE_TYPES as readonly string[]).includes(m.type)) return refuse(`unknown type ${m.type}: refused, not guessed at`, !link.verified);

    if (!link.verified) {
      if (m.type !== "hello") return refuse(`${m.type} before the hello`, true);
      return this.hello(ws, link, m);
    }
    const row = this.row(link.device)!;
    if (m.seq <= row.last_seq) return refuse(`seq ${m.seq} again (last was ${row.last_seq}): a duplicate or a replay`);
    if (m.seq > row.last_seq + 1 && !link.reconciling) this.audit("seq", link.device, `seq jumped from ${row.last_seq} to ${m.seq}: ${m.seq - row.last_seq - 1} messages not seen`);
    this.sql.exec(`UPDATE devices SET last_seq = ?, last_seen = ?, last_mono = ? WHERE device = ?`, m.seq, this.now(), m.mono_ms, link.device);

    if (m.type === "hello") return refuse("a second hello on an open link");
    if (m.type === "backlog") {
      const b = BacklogBody.safeParse(m.body);
      if (!b.success) return refuse(`backlog: ${problem(b.error)}`);
      return this.backlog(ws, link, b.data.readings);
    }
    if (m.type === "state") {
      const s = StateBody.safeParse(m.body);
      if (!s.success) return refuse(`state: ${problem(s.error)}`);
      return this.report(link.device, { taken_at: m.taken_at, ...s.data }, true);
    }
    // A reading, live.
    const err = this.store(link.device, m);
    if (err) return refuse(err);
    const drift = this.now() - Date.parse(m.taken_at);
    if (Math.abs(drift) > CLOCK_SLACK_MS && !link.clockNoted) {
      link.clockNoted = true;
      ws.serializeAttachment(link);
      this.audit("clock", link.device, `the device's time of day is ${Math.round(Math.abs(drift) / 1000)} s ${drift > 0 ? "behind" : "ahead of"} the twin's; its monotonic clock keeps the order`);
    }
  }

  /** The device proves it holds the enrolled key by signing this link's fresh random value. */
  private async hello(ws: WebSocket, link: Link, m: Envelope) {
    const h = HelloBody.safeParse(m.body);
    const key = await crypto.subtle.importKey("spki", Uint8Array.from(atob(link.publicKey), (c) => c.charCodeAt(0)), { name: "Ed25519" }, false, ["verify"]);
    const good = h.success && (await crypto.subtle.verify({ name: "Ed25519" }, key, b64urlBytes(h.data.signature), new TextEncoder().encode(link.nonce)).catch(() => false));
    if (!good) {
      this.audit("link_refused", link.device, "the signature does not match the enrolled key: no link");
      ws.close(1008, "bad signature");
      return;
    }
    // The site's offset comes from the device's own times. The envelope allows only Z or +hh:mm, but check anyway.
    const tz = offsetOf(m.taken_at);
    if (!tz) {
      this.audit("link_refused", link.device, `the hello's time ${m.taken_at} has no offset the twin can read: no link`);
      ws.close(1008, "no time offset");
      return;
    }
    // One link per device: a new one replaces any the twin still thinks is open.
    for (const old of this.links(link.device)) old.close(1000, "replaced by a new link");
    link.verified = true;
    link.reconciling = true;
    ws.serializeAttachment(link);
    this.setMeta("tz", tz);
    const now = this.now();
    if (!this.row(link.device)) {
      this.sql.exec(`INSERT INTO devices (device, online, offline_since, reported, last_seq, last_seen, last_mono, tz, opened_at) VALUES (?, 0, NULL, NULL, ?, ?, ?, ?, ?)`,
        link.device, m.seq, now, m.mono_ms, tz, now);
    } else {
      this.sql.exec(`UPDATE devices SET last_seq = ?, last_seen = ?, last_mono = ?, tz = ?, opened_at = ? WHERE device = ?`, m.seq, now, m.mono_ms, tz, now, link.device);
    }
    this.audit("link_open", link.device, `the link opened; the device proved its key`);
    ws.send(JSON.stringify(this.envelope("welcome", {}, link.device)));
  }

  /** Store one reading, once, by device and taken_at. Returns why not, or null. */
  private store(device: string, m: Envelope, raise = true): string | null {
    if (m.type !== "reading") return `a ${m.type} where a reading should be`;
    const r = ReadingBody.safeParse(m.body);
    if (!r.success) return `reading: ${problem(r.error)}`;
    const at = Date.parse(m.taken_at);
    if (at > this.now() + CLOCK_SLACK_MS) return `a reading taken at ${m.taken_at} is in the future: refused`;
    this.sql.exec(`INSERT OR IGNORE INTO readings VALUES (?, ?, ?, ?, ?, ?)`, device, at, m.taken_at, m.mono_ms, JSON.stringify(r.data), this.now());
    this.report(device, { taken_at: m.taken_at, ...r.data }, raise);
    return null;
  }

  /** Reported state: the newest the device has said. A change to door, compressor, fan or stop raises the revision. */
  private report(device: string, r: Reported, raise: boolean) {
    const row = this.row(device)!;
    const was: Reported | null = row.reported ? JSON.parse(row.reported) : null;
    if (was && Date.parse(was.taken_at) > Date.parse(r.taken_at)) return; // an older reading never overwrites a newer one
    const next = { ...was, ...r };
    this.sql.exec(`UPDATE devices SET reported = ? WHERE device = ?`, JSON.stringify(next), device);
    if (raise && was && discrete(was) !== discrete(next)) this.raise("a reported change");
  }

  /** Reconnect, in the order of 42.3: store the readings, expire what expired, raise the revision, audit the gap. */
  private backlog(ws: WebSocket, link: Link, readings: Envelope[]) {
    const refused: string[] = [];
    for (const m of [...readings].sort((a, b) => Date.parse(a.taken_at) - Date.parse(b.taken_at))) {
      const err = this.store(link.device, m, false);
      if (err) refused.push(err);
    }
    if (refused.length) this.audit("message_refused", link.device, `backlog: ${refused.length} refused (${refused[0]})`);
    if (!link.reconciling) return; // the same readings again: stored once, nothing else changes
    const now = this.now();
    for (const d of this.sql.exec(`SELECT * FROM desired WHERE device = ? AND status = 'sent' AND expires_at <= ?`, link.device, now).toArray() as any[]) {
      this.sql.exec(`UPDATE desired SET status = 'expired' WHERE device = ? AND target = ?`, link.device, d.target);
      this.audit("expired", link.device, `${d.command_id}: ${d.target} ${d.value} expired at ${this.local(d.expires_at, link.device).slice(11, 19)}, during the gap; not retried`);
    }
    const row = this.row(link.device)!;
    this.raise(row.offline_since ? "the reconnect" : "the link opening");
    if (row.offline_since) {
      const from = this.local(row.offline_since, link.device), to = this.local(row.opened_at!, link.device);
      this.audit("gap", link.device, `link down from ${from.slice(11, 19)} to ${to.slice(11, 19)}; ${readings.length} readings sent after it, stored in their own minutes`,
        { from, to, readings: readings.length });
    }
    this.sql.exec(`UPDATE devices SET online = 1, offline_since = NULL WHERE device = ?`, link.device);
    link.reconciling = false;
    ws.serializeAttachment(link);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    this.closed(ws, `closed (${code}${reason ? `: ${reason}` : ""})`);
    try { ws.close(1000, "bye"); } catch { /* already closed */ }
  }

  async webSocketError(ws: WebSocket) {
    this.closed(ws, "an error on the link");
  }

  private closed(ws: WebSocket, how: string) {
    const link = ws.deserializeAttachment() as Link | null;
    if (!link?.verified) return;
    if (this.links(link.device).some((other) => other !== ws)) return; // replaced by a newer link
    const row = this.row(link.device);
    if (!row || (row.online === 0 && row.offline_since)) return;
    this.sql.exec(`UPDATE devices SET online = 0, offline_since = ? WHERE device = ?`, this.now(), link.device);
    this.audit("link_closed", link.device, `the link ${how}: the device is offline`);
  }

  // ---- the worker's side: commands, and what the twin knows ----

  /** A command from the worker. Refused with its reason, or accepted, made desired state and sent on. Never queued. */
  async command(input: unknown): Promise<CommandResult> {
    const parsed = Command.safeParse(input);
    const rev = this.revision;
    if (!parsed.success) return { accepted: false, reason: `not a command: ${problem(parsed.error)}`, revision: rev };
    const c = parsed.data;
    const now = this.now();
    const row = this.row(c.device);
    const reported: Reported | null = row?.reported ? JSON.parse(row.reported) : null;
    const refuse = (reason: string): CommandResult => {
      this.audit("refused", c.device, `${c.id}: ${c.target} ${JSON.stringify(c.value)} refused: ${reason}`, { id: c.id, reason });
      return { accepted: false, reason, revision: rev };
    };
    if (Date.parse(c.expires_at) <= now) return refuse(`expired at ${this.local(Date.parse(c.expires_at), c.device).slice(11, 19)}; decide again on the current picture`);
    if (c.decided_on_revision !== rev)
      return refuse(`decided on revision ${c.decided_on_revision}; the site is at revision ${rev} since ${this.meta("revision_why") ?? "it started"}`);
    if (!row || row.online !== 1)
      return refuse(row?.offline_since ? `device offline since ${this.local(row.offline_since, c.device).slice(11, 19)}; nothing is queued` : "device offline: it has no link; nothing is queued");
    if (reported?.stop === "latched") return refuse(`stop latched at ${reported.taken_at.slice(11, 19)} by the device; only a person on site resets it`);
    const limit = checkLimits(LIMITS, c, reported);
    if (limit) return refuse(limit);
    if (LIMITS.adjustable[c.target]?.needs_approval) {
      const why = await this.approvalProblem(c, rev, now);
      if (why) return refuse(why);
    }
    this.raise("an accepted command");
    const revision = this.revision;
    const expires = Date.parse(c.expires_at);
    this.sql.exec(`INSERT OR REPLACE INTO desired VALUES (?, ?, ?, ?, ?, ?, 'sent')`, c.device, c.target, JSON.stringify(c.value), c.id, revision, expires);
    this.audit("command", c.device, `${c.id}: ${c.target} ${JSON.stringify(c.value)} accepted at revision ${revision}, expires ${this.local(expires, c.device).slice(11, 19)}`);
    // The device checks the expiry again on its own monotonic clock: tell it when that is, on that clock.
    const expires_mono_ms = (row.last_mono ?? 0) + (expires - (row.last_seen ?? now));
    for (const ws of this.links(c.device))
      ws.send(JSON.stringify(this.envelope("command", { id: c.id, target: c.target, value: c.value, revision, expires_at: c.expires_at, expires_mono_ms }, c.device)));
    return { accepted: true, revision };
  }

  // ---- Lab 43: the twin's side of the gate ----

  /** Which company and site this twin is, from its own name: org:<orgId>:site:<siteId>. */
  private whoAmI(): { orgId: string; siteId: string } | null {
    const m = (this.meta("name") ?? "").match(/^org:([^:]+):site:([^:]+)$/);
    return m ? { orgId: m[1], siteId: m[2] } : null;
  }
  private used(nonce: string) {
    return this.sql.exec(`SELECT 1 FROM used WHERE nonce = ?`, nonce).toArray().length > 0;
  }
  private use(nonce: string, kind: string) {
    this.sql.exec(`INSERT INTO used VALUES (?, ?, ?)`, nonce, kind, this.now());
  }
  /** The device's resume list, as the owner enrolled it: who may clear its stop, with their public keys. */
  private async resumeList(device: string): Promise<Listed[]> {
    const who = this.whoAmI();
    if (!who) return [];
    const list = await this.env.ENROLLMENT.get(`resume:${who.orgId}:${who.siteId}:${device}`, "json");
    return Array.isArray(list) ? (list as Listed[]) : [];
  }

  /** Null if the command carries a person's signed approval of exactly this change on this revision, or why not. */
  private async approvalProblem(c: Command, rev: number, now: number): Promise<string | null> {
    if (!c.approval) return `${c.target} needs a person's approval, signed on their phone; none came with ${c.id}`;
    const who = this.whoAmI();
    const person = who ? ((await this.env.ENROLLMENT.get(`person:${who.orgId}:${c.approval.by}`, "json")) as { publicKey?: string } | null) : null;
    const v = await verify(c.approval, person?.publicKey, ApprovalBody);
    if (!v.ok) return `approval refused: ${v.reason}`;
    const b = v.body;
    if (b.kind !== c.target || canonical(b.args) !== canonical(c.value))
      return `the approval is for ${b.kind} ${canonical(b.args)}, not ${c.target} ${canonical(c.value)}`;
    if (b.revision !== rev) return `the approval names revision ${b.revision}; the site is at revision ${rev}`;
    if (Date.parse(b.expires_at) <= now) return `the approval expired at ${b.expires_at.slice(11, 19)}`;
    if (this.used(b.nonce)) return "this approval was used before";
    this.use(b.nonce, "approval");
    return null;
  }

  /** The gate's decision on a request, kept in the audit with its check, rule and value (43.2). */
  async record(decision: Record<string, unknown>) {
    const d = typeof decision === "object" && decision ? decision : {};
    const what = `${(d as any).request?.kind ?? "request"} ${JSON.stringify((d as any).request?.args ?? {})}`;
    this.audit("gate", null, `${what}: ${(d as any).outcome ?? "decided"}${(d as any).check ? ` at check ${(d as any).check}` : ""}${(d as any).reason ? `: ${(d as any).reason}` : ""}`, d);
  }

  /** A signed resume from a person's phone (43.3). Checked here, then sent to the device, which checks it again. */
  async resume(input: unknown): Promise<{ accepted: boolean; reason?: string; revision: number }> {
    const rev = this.revision;
    const now = this.now();
    const s = Signed.safeParse(input);
    const refuse = (reason: string, device: string | null = null) => {
      this.audit("refused", device, `resume from ${s.success ? s.data.by : "nobody"} refused: ${reason}`, { reason });
      return { accepted: false, reason, revision: rev };
    };
    if (!s.success) return refuse("not a signed resume");
    let named: string;
    try { named = String(JSON.parse(s.data.payload).device); } catch { return refuse("the signed payload is not JSON"); }
    const row = this.row(named);
    if (!row) return refuse(`no device ${named} at this site`);
    const listed = (await this.resumeList(named)).find((p) => p.person === s.data.by);
    if (!listed) return refuse(`${s.data.by} is not on ${named}'s resume list`, named);
    const v = await verify(s.data, listed.publicKey, ResumeBody);
    if (!v.ok) return refuse(v.reason, named);
    const b = v.body;
    const issued = Date.parse(b.issued_at), expires = Date.parse(b.expires_at);
    if (expires <= issued || expires - issued > RESUME_MAX_LIFE_MS) return refuse(`a resume lives at most ${RESUME_MAX_LIFE_MS / 1000} s`, named);
    if (expires <= now) return refuse(`expired at ${b.expires_at.slice(11, 19)}`, named);
    if (issued > now + PHONE_SKEW_MS) return refuse(`signed at ${b.issued_at.slice(11, 19)}, ahead of the twin's clock`, named);
    if (this.used(b.nonce)) return refuse("this resume was used before: a replay", named);
    if (row.online !== 1) return refuse("the device is offline; nothing is queued", named);
    const reported: Reported | null = row.reported ? JSON.parse(row.reported) : null;
    if (reported?.stop !== "latched") return refuse("nothing to clear: the stop is not latched", named);
    this.use(b.nonce, "resume");
    this.audit("resume", named, `resume signed by ${listed.name} passed on to the device, which checks it again`, { by: b.by });
    for (const ws of this.links(named)) ws.send(JSON.stringify(this.envelope("resume", { by: s.data.by, payload: s.data.payload, signature: s.data.signature }, named)));
    return { accepted: true, revision: rev };
  }

  async snapshot() {
    const devices: Record<string, any> = {};
    for (const r of this.sql.exec(`SELECT * FROM devices`).toArray() as unknown as DeviceRow[]) {
      const desired: Record<string, any> = {};
      for (const d of this.sql.exec(`SELECT * FROM desired WHERE device = ?`, r.device).toArray() as any[])
        desired[d.target] = { value: JSON.parse(d.value), command_id: d.command_id, revision: d.revision, expires_at: this.local(d.expires_at, r.device), status: d.status };
      devices[r.device] = {
        online: r.online === 1,
        offline_since: r.offline_since ? this.local(r.offline_since, r.device) : null,
        reported: r.reported ? JSON.parse(r.reported) : null,
        desired,
        last_seen: r.last_seen ? this.local(r.last_seen, r.device) : null,
        // Who may clear the stop, by name: the gate tells the person who to ask. Never the keys.
        resume_list: (await this.resumeList(r.device)).map((p) => ({ person: p.person, name: p.name })),
      };
    }
    const audit = (this.sql.exec(`SELECT * FROM audit ORDER BY id`).toArray() as any[]).map((a) => ({
      at: this.local(a.at, a.device ?? undefined), kind: a.kind, device: a.device, text: a.text, ...JSON.parse(a.data),
    }));
    return { name: this.meta("name"), revision: this.revision, messages: Number(this.meta("messages") ?? 0), devices, audit };
  }

  async readings(device: string) {
    return (this.sql.exec(`SELECT * FROM readings WHERE device = ? ORDER BY taken_at`, device).toArray() as any[]).map((r) => ({
      taken_at: r.taken_at_text, mono_ms: r.mono_ms, ...JSON.parse(r.body), received_at: this.local(r.received_at, device),
    }));
  }

  /** Tests only: what time it is on the reference day. Refused unless TWIN_TEST_CLOCK is "on". */
  async setClock(iso: string) {
    if (this.env.TWIN_TEST_CLOCK !== "on") throw new Error("the test clock is off");
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) throw new Error(`not a time: ${iso}`);
    this.setMeta("clock", ms);
  }
}
