// The AP portal: a Cloudflare Worker, brightline-portal (Lab 23). A person signs in, and asks the AP worker
// a question. The portal's server decides who is asking and which vault to use, and starts the session.
//
//   GET  /                           the question box, and the company's morning triage reports
//   GET  /sign-in                    Task 10a  start Chapter 18's sign-in (src/sign-in.ts)
//   GET  /callback                   Task 10a  finish it, check the ID token, keep the tokens in the person's vault
//   POST /question                   Task 10b  start a session for the signed-in person (src/hosted/start-session.ts)
//   GET  /sessions/:id/stream        Task 10c  the session's events, for its own person only (23.12)
//   POST /sessions/:id/confirmation  Task 10c  allow or deny a waiting tool call (23.8), with the form token
//   POST /sessions/:id/interrupt     Task 10c  stop the session's current work (23.3)
//   POST /hooks/claude               Task 17   the platform's signed messages, checked and deduplicated (23.15)
//   scheduled, every hour            Task 17   the reconcile job
//
// Three rules hold in every route. The person and the company come only from the portal's own signed cookie,
// which the callback fills from the verified ID token (23.11). The portal stores and logs no token (23.10).
// And only the person who started a session may watch, confirm or interrupt it: anyone else gets 404 (23.12).
import { citesPolicyLine } from "../../../src/rules/cites.ts";
import { startPersonSession } from "../../../src/hosted/start-session.ts";
import { readCookie, seal, SESSION_COOKIE, SESSION_SECONDS, signedIn, SIGNIN_COOKIE, unseal, type SignedIn } from "./cookies.ts";
import extractPrompt from "../../../prompts/extract-invoice.v3.md";
import extractSchema from "../../../schemas/invoice-extraction.schema.json";
import { EXTRACTION_CRON, messagesClient, runMorningExtraction } from "./extraction.ts";
import { receiveHook, reconcile, type HookDeps } from "./hooks.ts";
import { verifyIdToken } from "./id-token.ts";
import { answerPage, DID_NOT_FINISH, homePage, NO_CITATION, notFound, refused, signedOutPage, signInAgainPage, type Answer } from "./pages.ts";
import { authenticationFailed, eventsUntilIdle, lastMessage, platformOf, sessionEvents, stopReason, type Platform, type SessionEvent } from "./platform.ts";
import { formTokenMatches, newFormToken, sessionCookie, withSecurity } from "./security.ts";
import { exchangeCode, startSignIn, stateMatches, type Send, type SignInConfig } from "./sign-in.ts";
import { store, type D1, type Store } from "./store.ts";
import { checkVault, keepTokens } from "./vaults.ts";

type Binding = { fetch: (request: Request) => Promise<Response> };

export interface Env {
  /** The sign-in server, through a service binding: a Worker cannot fetch another of the same account by
   *  its workers.dev address (the connector's wrangler.jsonc says the same). */
  AUTH?: Binding;
  /** The sign-in server's private entry, for GET /internal/membership. Only a service binding reaches it (Task 9). */
  AUTH_INTERNAL?: Binding;
  /** The portal's own D1 database (Task 9). */
  DB?: D1;
  /** Settings, not secrets: see wrangler.jsonc. */
  AP_ISSUER?: string;
  AP_RESOURCE?: string;
  PORTAL_URL?: string;
  /** The lab's date, such as "Monday, April 5, 2027". Unset in production, where the real date is used (Task 10b). */
  LAB_TODAY?: string;
  /** The model the extraction step calls (Lab 24, Task 2). Not a secret. */
  EXTRACT_MODEL?: string;
  /** "staging" keeps the most recent webhook delivery in webhook_debug (Task 17). */
  PORTAL_ENV?: string;
  /** Worker secrets, set by you with `npx wrangler secret put <NAME> --env staging` in apps/portal/:
   *  PORTAL_CLIENT_ID and PORTAL_CLIENT_SECRET (Task 9), ANTHROPIC_API_KEY (Task 10a), WEBHOOK_SIGNING_SECRET (Task 17). */
  PORTAL_CLIENT_ID?: string;
  PORTAL_CLIENT_SECRET?: string;
  ANTHROPIC_API_KEY?: string;
  WEBHOOK_SIGNING_SECRET?: string;
}

/** What the routes work with. The tests pass a fake platform, a database in memory and a fixed clock. */
export type Deps = { platform: Platform; db: Store; now: () => Date };

/** The scopes the four tools need, offline_access for a refresh token, and openid for an ID token (Task 9). */
export const SCOPE = "ap:read ap:vendors.read offline_access openid";
/** What the vault's refresh block asks for: the same without openid, which only a sign-in needs (F4). */
export const REFRESH_SCOPE = "ap:read ap:vendors.read offline_access";

const need = (value: string | undefined, name: string): string => {
  if (!value) throw new Error(`${name} is not set for the portal`);
  return value;
};

function dbOf(env: Env): Store {
  if (!env.DB) throw new Error("DB is not set for the portal: its D1 database (Task 9)");
  return store(env.DB);
}

function signInConfig(env: Env): SignInConfig {
  const issuer = need(env.AP_ISSUER, "AP_ISSUER");
  return {
    authorizeEndpoint: `${issuer}/oauth2/authorize`,
    tokenEndpoint: `${issuer}/oauth2/token`,
    clientId: need(env.PORTAL_CLIENT_ID, "PORTAL_CLIENT_ID"),
    redirectUri: `${need(env.PORTAL_URL, "PORTAL_URL")}/callback`,
    resource: need(env.AP_RESOURCE, "AP_RESOURCE"),
    scope: SCOPE,
  };
}

const sendTo = (binding: Binding | undefined, name: string): Send => (request) => {
  if (!binding) throw new Error(`the ${name} service binding is not set for the portal`);
  return binding.fetch(request);
};

/** Is this person a member of this company right now? Asked of the sign-in server, never of the portal's
 *  own table (matrix row S5). Any failure to get a clear yes counts as no. */
async function isMember(env: Env, person: string, tenant: string): Promise<boolean> {
  if (!env.AUTH_INTERNAL) return false;
  const url = `https://auth.internal/internal/membership?person=${encodeURIComponent(person)}&tenant=${encodeURIComponent(tenant)}`;
  try {
    const res = await env.AUTH_INTERNAL.fetch(new Request(url, { headers: { Accept: "application/json" } }));
    return res.ok && ((await res.json()) as { member?: unknown }).member === true;
  } catch { return false; }
}

const redirect = (to: string, cookies: string[] = []) => {
  const headers = new Headers({ Location: to });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
};

/** The date line that starts every question: nothing else gives a hosted worker the date (Task 10b). */
export function todayLine(env: Env, now: Date): string {
  const today = env.LAB_TODAY ?? new Intl.DateTimeFormat("en-US",
    { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(now);
  return `Today is ${today}.`;
}

// --- Sign-in (Task 10a) -----------------------------------------------------------------------------

async function signInStart(env: Env): Promise<Response> {
  const s = await startSignIn(signInConfig(env));
  const kept = await seal({ state: s.state, verifier: s.verifier }, need(env.PORTAL_CLIENT_SECRET, "PORTAL_CLIENT_SECRET"));
  return redirect(s.url, [sessionCookie(SIGNIN_COOKIE, kept, 600)]);
}

async function callback(request: Request, env: Env, d: Deps): Promise<Response> {
  const secret = need(env.PORTAL_CLIENT_SECRET, "PORTAL_CLIENT_SECRET");
  const config = signInConfig(env);
  const query = new URL(request.url).searchParams;
  const kept = await unseal<{ state: string; verifier: string }>(readCookie(request, SIGNIN_COOKIE), secret);
  const code = query.get("code");
  if (!kept || !code || !stateMatches(query.get("state"), kept.state)) return refused("This sign-in was not started in this browser. Start again at /sign-in.", 400);
  const send = sendTo(env.AUTH, "AUTH");
  const now = d.now();
  let tokens: Record<string, unknown>;
  let who;
  try {
    tokens = await exchangeCode(config, secret, code, kept.verifier, send);
    // The person and the company come from the verified ID token, and from nothing else.
    who = await verifyIdToken(tokens.id_token, { issuer: need(env.AP_ISSUER, "AP_ISSUER"), clientId: config.clientId, send, now });
  } catch {
    return refused("The sign-in could not be checked. Start again at /sign-in.", 400);
  }
  if (typeof tokens.access_token !== "string" || typeof tokens.refresh_token !== "string") return refused("The sign-in server returned no tokens to keep. Start again at /sign-in.", 400);
  const seconds = typeof tokens.expires_in === "number" ? tokens.expires_in : 600;
  await keepTokens(d.platform, d.db, who,
    { accessToken: tokens.access_token, refreshToken: tokens.refresh_token, expiresAt: new Date(now.getTime() + seconds * 1000).toISOString() },
    { resource: config.resource, tokenEndpoint: config.tokenEndpoint, clientId: config.clientId, clientSecret: secret, scope: REFRESH_SCOPE }, now);
  const session: SignedIn = { ...who, form: newFormToken(), exp: Math.floor(now.getTime() / 1000) + SESSION_SECONDS };
  return redirect("/", [sessionCookie(SESSION_COOKIE, await seal(session, secret), SESSION_SECONDS), sessionCookie(SIGNIN_COOKIE, "", 0)]);
}

// --- A question (Tasks 10b and 16) ------------------------------------------------------------------

/** What the page shows for a session that has gone idle (Task 10b, step 3). */
export function answerOf(sessionId: string, events: readonly SessionEvent[]): Answer {
  const reason = stopReason(events);
  if (reason === "retries_exhausted" || reason === "refusal" || reason === "terminated" || reason === undefined) return { sessionId, text: DID_NOT_FINISH };
  if (reason === "budget_reached") return { sessionId, text: "The run reached its budget before it finished." };
  const text = lastMessage(events);
  if (reason === "requires_action") {
    const idle = events.findLast((e) => e.type === "session.status_idle");
    return { sessionId, text, waitingOn: (idle?.stop_reason as { event_ids?: string[] }).event_ids ?? [] };
  }
  return citesPolicyLine(text) ? { sessionId, text } : { sessionId, text, label: NO_CITATION };
}

async function question(env: Env, d: Deps, who: SignedIn, form: FormData): Promise<Response> {
  const asked = String(form.get("question") ?? "").trim();
  if (!asked || asked.length > 2000) return refused("Ask one question, of at most 2,000 characters.", 400);
  // Who is asking, and for which company: from the cookie. Nothing in the form, the address or the question
  // reaches the choice of vault. A vault_id field in the request is never read (matrix rows S1 and S2).
  if (!(await isMember(env, who.person, who.company))) return refused("You are not a member of this company now.", 403);
  const vault = await d.db.vaultFor(who.person, who.company);
  if (!vault || vault.status === "needs_sign_in") return signInAgainPage();
  const { session } = await startPersonSession(d.platform, {
    person: who.person, company: who.company, vaultId: vault.vault_id, kind: "question",
    message: `${todayLine(env, d.now())}\n\n${asked}`,
    record: (row) => d.db.addSession(row).then(() => undefined), now: d.now,
  });
  const events = await eventsUntilIdle(d.platform, session.id);
  // A refused sign-in at the connector: ask the platform why. `invalid` means sign in again (Task 16).
  if (authenticationFailed(events) && (await checkVault(d.platform, d.db, vault, d.now())) === "invalid") return signInAgainPage();
  return answerPage(who, asked, answerOf(session.id, events));
}

// --- A session's own routes (Task 10c) --------------------------------------------------------------

function streamOf(platform: Platform, sessionId: string): Response {
  const encoder = new TextEncoder();
  const events = sessionEvents(platform, sessionId);
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await events.next();
      if (next.done) controller.close();
      // One event a line, as JSON text. The page shows it as text, never as HTML.
      else controller.enqueue(encoder.encode(`data: ${JSON.stringify(next.value)}\n\n`));
    },
    async cancel() { await events.return(undefined); },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
}

// --- The router -------------------------------------------------------------------------------------

const SESSION_ROUTE = /^\/sessions\/([^/]+)\/(stream|confirmation|interrupt)$/;

export async function handle(request: Request, env: Env, deps?: Partial<Deps>): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const now = deps?.now ?? (() => new Date());
  // Made only when a route needs them, so a page that needs no platform call works without the key.
  const d = (): Deps => ({
    platform: deps?.platform ?? platformOf(env.ANTHROPIC_API_KEY),
    db: deps?.db ?? dbOf(env),
    now,
  });
  const isMethod = (m: string) => (method === m ? undefined : refused("Method not allowed.", 405));

  if (pathname === "/hooks/claude") {
    return isMethod("POST") ?? receiveHook(request, hookDeps(env, d()));
  }
  if (pathname === "/sign-in") return isMethod("GET") ?? signInStart(env);
  if (pathname === "/callback") return isMethod("GET") ?? callback(request, env, d());

  const who = await signedIn(request, env.PORTAL_CLIENT_SECRET, now());
  if (pathname === "/") {
    if (method !== "GET") return refused("Method not allowed.", 405);
    if (!who) return signedOutPage();
    const db = d().db;
    return homePage(who, await db.latestReports(who.company), await db.latestRuns(who.company), await db.latestExtractions(who.company));
  }

  const session = pathname.match(SESSION_ROUTE);
  if (pathname !== "/question" && !session) return notFound();
  if (session ? method !== (session[2] === "stream" ? "GET" : "POST") : method !== "POST") return refused("Method not allowed.", 405);
  if (!who) return refused("Sign in first, at /sign-in.", 401);

  // Every POST carries the form token the portal wrote into its own page (23.12). Another site cannot know it.
  let form = new FormData();
  if (method === "POST") {
    form = await request.formData().catch(() => new FormData());
    if (!formTokenMatches(form.get("form_token") as string | null, who.form)) return refused("This form did not come from the portal's own page.", 403);
  }
  if (!session) return question(env, d(), who, form);

  // The session must be one this person started for this company. Any other id gets the same 404 as an
  // id that does not exist, so the answer tells nothing about whether the session exists (23.12, row S8).
  const { platform, db } = d();
  const [, sessionId, action] = session;
  if (!(await db.ownedSession(sessionId, who.person, who.company))) return notFound();
  if (action === "stream") return streamOf(platform, sessionId);
  if (action === "interrupt") {
    await platform.sessions.events.send(sessionId, { events: [{ type: "user.interrupt" }] });
    return redirect("/");
  }
  const result = form.get("result"), toolUseId = String(form.get("tool_use_id") ?? "");
  if ((result !== "allow" && result !== "deny") || !toolUseId) return refused("A confirmation names a tool call, and says allow or deny.", 400);
  await platform.sessions.events.send(sessionId, { events: [{ type: "user.tool_confirmation", tool_use_id: toolUseId, result }] });
  return answerPage(who, "(your confirmation)", answerOf(sessionId, await eventsUntilIdle(platform, sessionId)));
}

function hookDeps(env: Env, d: Deps): HookDeps {
  return {
    platform: d.platform, db: d.db, now: d.now(), signingSecret: env.WEBHOOK_SIGNING_SECRET,
    keepDeliveries: env.PORTAL_ENV === "staging", isMember: (person, tenant) => isMember(env, person, tenant),
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withSecurity(await handle(request, env));
  },
  /** The hourly reconcile job (Task 17): wrangler.jsonc's cron trigger starts it. */
  async scheduled(controller: unknown, env: Env): Promise<void> {
    // 7:00 a.m. in New York, before the 7:10 triage session: read each new invoice into fields (Lab 24, Task 2).
    if ((controller as { cron?: string } | null)?.cron === EXTRACTION_CRON) {
      const s = await runMorningExtraction({ client: messagesClient(env.ANTHROPIC_API_KEY), prompt: extractPrompt, schema: extractSchema, model: env.EXTRACT_MODEL ?? "", db: dbOf(env), now: new Date() });
      console.log(`extraction: ${s.read} invoices read, ${s.ok} passed all three gates, ${s.needsReview} need review`);
      return;
    }
    const result = await reconcile(hookDeps(env, { platform: platformOf(env.ANTHROPIC_API_KEY), db: dbOf(env), now: () => new Date() }));
    console.log(`reconcile: ${result.sessions} sessions listed, ${result.handled} handled, ${result.archived} vaults archived`);
  },
};
