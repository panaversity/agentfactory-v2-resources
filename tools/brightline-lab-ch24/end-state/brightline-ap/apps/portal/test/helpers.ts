// What the portal's offline tests share: a D1 database in memory, made from the real migrations, a fake
// platform client that calls nothing and spends nothing, and a fake sign-in server with its own signing key.
// Nothing here is a real key, token or secret: every value is made up for the test and says so.
import { createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import Anthropic from "@anthropic-ai/sdk";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { handle, type Env } from "../src/index.ts";
import type { Platform, SessionEvent } from "../src/platform.ts";
import { store, type D1, type D1Statement } from "../src/store.ts";

export const BASE = "https://brightline-portal-staging.example.workers.dev";
export const ISSUER = "https://auth.example/api/auth";
export const RESOURCE = "https://ap.example/mcp";
export const NOW = new Date("2027-04-05T13:00:00Z"); // Monday, April 5, 2027, 9:00 a.m. in New York
export const WEBHOOK_SECRET = `whsec_${Buffer.from("a made-up signing secret for tests").toString("base64")}`;

/** The portal's tables in memory, from apps/portal/migrations/, behind the part of D1 the portal uses. */
export function memoryDb() {
  const sqlite = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const name of readdirSync(dir).sort()) sqlite.exec(readFileSync(new URL(name, dir), "utf8"));
  const d1: D1 = {
    prepare(sql: string) {
      let values: unknown[] = [];
      const statement: D1Statement = {
        bind(...v: unknown[]) { values = v; return statement; },
        async run() { sqlite.prepare(sql).run(...(values as never[])); },
        async first<T>() { return (sqlite.prepare(sql).get(...(values as never[])) ?? null) as T | null; },
        async all<T>() { return { results: sqlite.prepare(sql).all(...(values as never[])) as T[] }; },
      };
      return statement;
    },
  };
  const rows = (table: string) => sqlite.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[];
  /** Every value in every table, as one text: for the test that no token is stored. */
  const everything = () => JSON.stringify(["agent_vaults", "portal_sessions", "webhook_events", "webhook_debug", "reports", "report_runs"].map(rows));
  return { db: store(d1), rows, everything };
}

async function* each<T>(items: readonly T[]) { yield* items; }

export type FakeSession = { id: string; vault_ids: string[]; status: string; created_at: string; deployment_id: string | null; events: SessionEvent[]; params?: any };

/** A stand-in for the platform's client. It records what the portal asks of it. */
export function fakePlatform() {
  const state = {
    vaults: new Map<string, { id: string; display_name: string; metadata: Record<string, string>; archived_at: string | null }>(),
    credentialCreates: [] as { vaultId: string; params: any }[],
    credentialUpdates: [] as { credentialId: string; params: any }[],
    sessions: new Map<string, FakeSession>(),
    deployments: new Map<string, { id: string; name: string; vault_ids: string[]; status: string }>(),
    runs: new Map<string, { id: string; deployment_id: string; created_at: string; session_id: null; error: { type: string } }>(),
    sent: [] as { sessionId: string; events: any[] }[],
    validation: "valid" as string,
    /** The events a new session plays: set by each test. */
    script: (_params: any): SessionEvent[] => answer("Nothing was scripted for this session."),
    /** What the session does after the portal sends it something: set by a test that needs it. */
    afterSend: (_session: FakeSession, _events: any[]): SessionEvent[] => [],
    n: 0,
  };
  const id = (prefix: string) => `${prefix}_${String(++state.n).padStart(3, "0")}`;
  const withIds = (events: SessionEvent[]) => events.map((e) => ({ ...e, id: e.id ?? id("sevt") }));
  const platform = {
    agents: { list: () => each([{ id: "agent_ap", name: "ap-worker", archived_at: null }]) },
    environments: { list: () => each([{ id: "env_ap", name: "ap-sandbox", archived_at: null }]) },
    vaults: {
      async create(p: any) { const v = { id: id("vlt"), display_name: p.display_name, metadata: p.metadata ?? {}, archived_at: null }; state.vaults.set(v.id, v); return v; },
      async retrieve(vaultId: string) { return state.vaults.get(vaultId)!; },
      async archive(vaultId: string) { const v = state.vaults.get(vaultId)!; v.archived_at = NOW.toISOString(); return v; },
      credentials: {
        async create(vaultId: string, params: any) { state.credentialCreates.push({ vaultId, params }); return { id: id("vcrd") }; },
        async update(credentialId: string, params: any) { state.credentialUpdates.push({ credentialId, params }); return { id: credentialId }; },
        async mcpOAuthValidate(credentialId: string, p: { vault_id: string }) { return { credential_id: credentialId, vault_id: p.vault_id, status: state.validation }; },
      },
    },
    sessions: {
      async create(params: any) {
        const s: FakeSession = { id: id("sesn"), vault_ids: params.vault_ids ?? [], status: "idle", created_at: NOW.toISOString(), deployment_id: null, events: [], params };
        s.events = withIds([...(params.initial_events ?? []), ...state.script(params)]);
        state.sessions.set(s.id, s);
        return s;
      },
      async retrieve(sessionId: string) { return state.sessions.get(sessionId)!; },
      list: (_params?: any) => each([...state.sessions.values()]),
      events: {
        list: (sessionId: string, _params?: any) => each(state.sessions.get(sessionId)!.events),
        async stream(sessionId: string) { return each(state.sessions.get(sessionId)!.events); },
        async send(sessionId: string, p: { events: any[] }) {
          const s = state.sessions.get(sessionId)!;
          state.sent.push({ sessionId, events: p.events });
          s.events.push(...withIds([...p.events, ...state.afterSend(s, p.events)]));
          return { data: [] };
        },
      },
    },
    deployments: {
      list: (p?: { status?: string }) => each([...state.deployments.values()].filter((d) => !p?.status || d.status === p.status)),
      async retrieve(deploymentId: string) { return state.deployments.get(deploymentId)!; },
      async pause(deploymentId: string) { const d = state.deployments.get(deploymentId)!; d.status = "paused"; return d; },
    },
    deploymentRuns: { async retrieve(runId: string) { return state.runs.get(runId)!; } },
    // The pinned SDK's own unwrap(), so the tests check real signatures. The client is given no key: unwrap() needs none.
    webhooks: new Anthropic({ apiKey: "not-a-key" }).beta.webhooks,
  };
  /** A session the schedule started, as the platform would list it. */
  const scheduled = (deploymentId: string, vaultId: string, events: SessionEvent[], createdAt = NOW.toISOString()): FakeSession => {
    const s: FakeSession = { id: id("sesn"), vault_ids: [vaultId], status: "idle", created_at: createdAt, deployment_id: deploymentId, events: withIds(events) };
    state.sessions.set(s.id, s);
    return s;
  };
  return { platform: platform as unknown as Platform, state, scheduled };
}

const text = (t: string) => [{ type: "text", text: t }];
/** A session that answers and finishes. */
export const answer = (t: string, stop: Record<string, unknown> = { type: "end_turn" }): SessionEvent[] => [
  { type: "session.status_running" }, { type: "agent.message", content: text(t) }, { type: "session.status_idle", stop_reason: stop, stop_details: null },
];

/** A fake sign-in server: its token endpoint, its published keys, and its private membership answer. */
export async function fakeSignInServer() {
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const other = await generateKeyPair("ES256");
  const state = {
    members: new Set<string>(),
    /** What the next code exchange returns as the person. */
    next: { sub: "user_ana", email: "ana@brightline.example", name: "Ana Morales", tenant: "org_brightline" },
    wrongSignature: false,
    n: 0,
    issued: [] as string[],
  };
  const idToken = (claims: Record<string, string>) => new SignJWT(claims).setProtectedHeader({ alg: "ES256", kid: "test-key" })
    .setIssuer(ISSUER).setAudience("brightline-portal").setIssuedAt(NOW).setExpirationTime(new Date(NOW.getTime() + 600_000))
    .sign(state.wrongSignature ? other.privateKey : privateKey);
  const AUTH = {
    async fetch(request: Request): Promise<Response> {
      const { pathname } = new URL(request.url);
      if (pathname.endsWith("/jwks")) return Response.json({ keys: [{ ...(await exportJWK(publicKey)), kid: "test-key", alg: "ES256" }] });
      if (pathname.endsWith("/oauth2/token")) {
        state.n++;
        // Made-up token values, shaped like real ones so the history scan and the no-token test can look for them.
        const access = `eyJ.test-access-${state.n}.sig`, refresh = `test-refresh-${state.n}`;
        state.issued.push(access, refresh);
        return Response.json({ access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 600, id_token: await idToken(state.next) });
      }
      return new Response("not found", { status: 404 });
    },
  };
  const AUTH_INTERNAL = {
    async fetch(request: Request): Promise<Response> {
      const q = new URL(request.url).searchParams;
      return Response.json({ member: state.members.has(`${q.get("person")}@${q.get("tenant")}`) });
    },
  };
  return { AUTH, AUTH_INTERNAL, state };
}

/** One portal for a test: its settings, its fakes, and a browser that keeps cookies. */
export async function portal() {
  const signIn = await fakeSignInServer();
  const { platform, state, scheduled } = fakePlatform();
  const data = memoryDb();
  const env: Env = {
    AUTH: signIn.AUTH, AUTH_INTERNAL: signIn.AUTH_INTERNAL, AP_ISSUER: ISSUER, AP_RESOURCE: RESOURCE, PORTAL_URL: BASE,
    LAB_TODAY: "Monday, April 5, 2027", PORTAL_ENV: "staging",
    PORTAL_CLIENT_ID: "brightline-portal", PORTAL_CLIENT_SECRET: "a-made-up-client-secret-for-tests", WEBHOOK_SIGNING_SECRET: WEBHOOK_SECRET,
  };
  const clock = { now: NOW };
  const deps = { platform, db: data.db, now: () => clock.now };
  const call = (request: Request) => handle(request, env, deps);

  /** A browser: it keeps the cookies the portal sets, and sends them back. */
  function browser() {
    const jar = new Map<string, string>();
    const go = async (method: string, path: string, form?: Record<string, string>) => {
      const headers = new Headers({ Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") });
      const res = await call(new Request(`${BASE}${path}`, { method, headers, body: form ? new URLSearchParams(form) : undefined }));
      for (const c of res.headers.getSetCookie()) { const [pair] = c.split(";"); const i = pair.indexOf("="); jar.set(pair.slice(0, i), pair.slice(i + 1)); }
      return res;
    };
    /** Signs a person in through /sign-in and /callback, as the fake sign-in server names them. */
    const signInAs = async (who: { sub: string; email: string; name: string; tenant: string }) => {
      signIn.state.next = who;
      signIn.state.members.add(`${who.sub}@${who.tenant}`);
      const start = await go("GET", "/sign-in");
      const state = new URL(start.headers.get("Location")!).searchParams.get("state")!;
      return go("GET", `/callback?code=code-1&state=${state}`);
    };
    /** The form token in the portal's own page. */
    const formToken = async () => (await (await go("GET", "/")).text()).match(/name="form_token" value="([^"]+)"/)?.[1] ?? "";
    const ask = async (question: string, extra: Record<string, string> = {}) => go("POST", "/question", { form_token: await formToken(), question, ...extra });
    return { go, signInAs, formToken, ask, jar };
  }
  return { env, deps, call, browser, signIn, state, scheduled, data, clock, platform };
}

export const ANA = { sub: "user_ana", email: "ana@brightline.example", name: "Ana Morales", tenant: "org_brightline" };
export const LUIS = { sub: "user_luis", email: "luis@cedarridge.example", name: "Luis Moreno", tenant: "org_cedar" };

/** A webhook delivery, signed as the Standard Webhooks scheme says (F5). */
export function delivery(event: Record<string, unknown>, o: { secret?: string; at?: Date; id?: string } = {}): Request {
  const body = JSON.stringify(event);
  const id = o.id ?? `msg_${String(event.id)}`;
  const timestamp = String(Math.floor((o.at ?? new Date()).getTime() / 1000));
  const key = Buffer.from((o.secret ?? WEBHOOK_SECRET).replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Request(`${BASE}/hooks/claude`, { method: "POST", body,
    headers: { "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": `v1,${signature}`, "Content-Type": "application/json" } });
}
