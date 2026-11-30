// The portal's offline tests (Lab 23, Tasks 10a to 18). A fake platform client, a fake sign-in server and a
// database in memory: no network, no key, no cost. Each group names the task and the matrix row it stands for.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import worker from "../src/index.ts";
import { NO_CITATION } from "../src/pages.ts";
import { reconcile } from "../src/hooks.ts";
import { handleMorningIdle, newYorkDate } from "../src/morning.ts";
import type { SessionEvent } from "../src/platform.ts";
import { ANA, answer, BASE, delivery, LUIS, NOW, portal, RESOURCE } from "./helpers.ts";

const triage = (name: string) => JSON.parse(readFileSync(new URL(`../../../tests/fixtures/triage/${name}.json`, import.meta.url), "utf8")) as SessionEvent[];

describe("sign-in and the vault (Task 10a)", () => {
  it("sends the browser to the sign-in server, and keeps state and the verifier in a signed cookie", async () => {
    const p = await portal();
    const res = await p.browser().go("GET", "/sign-in");
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toContain("https://auth.example/api/auth/oauth2/authorize?");
    const cookie = res.headers.getSetCookie()[0];
    for (const part of ["portal_signin=", "HttpOnly", "Secure", "SameSite=Lax"]) expect(cookie).toContain(part);
  });
  it("makes a vault with one mcp_oauth credential and a refresh block, and writes one active row", async () => {
    const p = await portal();
    expect((await p.browser().signInAs(ANA)).status).toBe(302);
    expect(p.state.vaults.size).toBe(1);
    expect([...p.state.vaults.values()][0].metadata).toEqual({ person_id: "user_ana", tenant_id: "org_brightline", person_name: "Ana Morales" });
    const { auth } = p.state.credentialCreates[0].params;
    expect(auth).toMatchObject({ type: "mcp_oauth", mcp_server_url: RESOURCE, expires_at: "2027-04-05T13:10:00.000Z" });
    expect(auth.refresh).toMatchObject({ token_endpoint: "https://auth.example/api/auth/oauth2/token", client_id: "brightline-portal",
      scope: "ap:read ap:vendors.read offline_access", token_endpoint_auth: { type: "client_secret_post" } });
    expect(p.data.rows("agent_vaults")).toMatchObject([{ person_id: "user_ana", tenant_id: "org_brightline", status: "active", email: "ana@brightline.example" }]);
  });
  it("stores no token anywhere in its own tables", async () => {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(ANA);
    p.state.script = () => answer("No open invoice is due this week.");
    await b.ask("Which invoices are due this week?");
    expect(p.signIn.state.issued).toHaveLength(2);
    for (const token of p.signIn.state.issued) expect(p.data.everything()).not.toContain(token);
    expect([...b.jar.values()].join(" ")).not.toContain("test-refresh");
  });
  it("fails the sign-in when the ID token's signature is wrong, and makes no vault", async () => {
    const p = await portal();
    p.signIn.state.wrongSignature = true;
    const res = await p.browser().signInAs(ANA);
    expect(res.status).toBe(400);
    expect(p.state.vaults.size).toBe(0);
    expect(p.data.rows("agent_vaults")).toEqual([]);
  });
  it("refuses a callback whose state is not this browser's", async () => {
    const p = await portal();
    const b = p.browser();
    await b.go("GET", "/sign-in");
    expect((await b.go("GET", "/callback?code=code-1&state=someone-elses")).status).toBe(400);
    expect((await p.browser().go("GET", "/callback?code=code-1&state=x")).status).toBe(400);
  });
  it("on a second sign-in, updates the same credential and makes no second one (a 409 never seen)", async () => {
    const p = await portal();
    await p.browser().signInAs(ANA);
    await p.browser().signInAs(ANA);
    expect(p.state.vaults.size).toBe(1);
    expect(p.state.credentialCreates).toHaveLength(1);
    expect(p.state.credentialUpdates).toHaveLength(1);
    expect(p.state.credentialUpdates[0].credentialId).toBe(p.data.rows("agent_vaults")[0].credential_id);
    expect(p.state.credentialUpdates[0].params.auth.refresh.refresh_token).toBe("test-refresh-2");
    expect(p.data.rows("agent_vaults")).toHaveLength(1);
  });
  it("gives a person a vault for each company (23.10)", async () => {
    const p = await portal();
    await p.browser().signInAs(ANA);
    await p.browser().signInAs(LUIS);
    expect(p.data.rows("agent_vaults").map((r) => r.tenant_id)).toEqual(["org_brightline", "org_cedar"]);
  });
});

describe("a question (Task 10b; matrix rows S1, S2, S3 and S5)", () => {
  it("starts the session with the asking person's one vault, the contract's budget and the date line", async () => {
    const p = await portal();
    const ana = p.browser(), luis = p.browser();
    await ana.signInAs(ANA);
    await luis.signInAs(LUIS);
    p.state.script = () => answer("No open invoice is due this week.");
    expect((await ana.ask("Which invoices are due this week?")).status).toBe(200);
    await luis.ask("Who is vendor V001, and what do we owe them?");
    const [anaVault, luisVault] = p.data.rows("agent_vaults").map((r) => r.vault_id);
    const [first, second] = [...p.state.sessions.values()];
    expect(first.params.vault_ids).toEqual([anaVault]);
    expect(second.params.vault_ids).toEqual([luisVault]);
    expect(first.params.budget).toEqual({ type: "limit", max_list_cost: { amount: "50", currency: "USD" } });
    expect(first.params.initial_events[0].content[0].text).toBe("Today is Monday, April 5, 2027.\n\nWhich invoices are due this week?");
    expect(p.data.rows("portal_sessions")).toMatchObject([
      { session_id: first.id, person_id: "user_ana", tenant_id: "org_brightline", vault_ids: JSON.stringify([anaVault]), kind: "question" },
      { session_id: second.id, person_id: "user_luis", tenant_id: "org_cedar", vault_ids: JSON.stringify([luisVault]), kind: "question" },
    ]);
  });
  it("ignores a vault id, a company or a budget sent by the browser", async () => {
    const p = await portal();
    const ana = p.browser();
    await p.browser().signInAs(LUIS);
    await ana.signInAs(ANA);
    const rows = p.data.rows("agent_vaults");
    const luisVault = rows.find((r) => r.tenant_id === "org_cedar")!.vault_id, anaVault = rows.find((r) => r.tenant_id === "org_brightline")!.vault_id;
    p.state.script = () => answer("Midwest Packaging Co.");
    await ana.ask("Who is vendor V001?", { vault_id: String(luisVault), company: "org_cedar", tenant_id: "org_cedar", budget_cents: "5000" });
    const [session] = [...p.state.sessions.values()];
    expect(session.params.vault_ids).toEqual([anaVault]);
    expect(session.params.metadata.tenant_id).toBe("org_brightline");
    expect(session.params.budget.max_list_cost.amount).toBe("50");
  });
  it("shows an answer that cites a policy line as it is, and one that cites none under the label", async () => {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(ANA);
    p.state.script = () => answer("It needs the controller's approval (docs/policies/ap-triage-rules.md:8).");
    expect(await (await b.ask("Who approves a $12,000.00 invoice?")).text()).not.toContain(NO_CITATION);
    p.state.script = () => answer("Midwest Packaging Co., Net 30.");
    const page = await (await b.ask("Who is vendor V001?")).text();
    expect(page).toContain(NO_CITATION);
    expect(page).toContain("Midwest Packaging Co., Net 30.");
  });
  it("shows 'The run did not finish.' for retries_exhausted and for refusal, in place of an answer", async () => {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(ANA);
    for (const stop of ["retries_exhausted", "refusal"]) {
      p.state.script = () => answer("half an answer", { type: stop });
      const page = await (await b.ask("Which invoices are open?")).text();
      expect(page).toContain("The run did not finish.");
      expect(page).not.toContain("half an answer");
    }
  });
  it("starts no session for a person who is no longer a member, whatever its own table says (row S5)", async () => {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(ANA);
    p.signIn.state.members.clear();
    expect((await b.ask("Which invoices are open?")).status).toBe(403);
    expect(p.state.sessions.size).toBe(0);
  });
  it("refuses a question from someone not signed in, and one without the page's form token", async () => {
    const p = await portal();
    const b = p.browser();
    expect((await b.go("POST", "/question", { question: "Which invoices are open?" })).status).toBe(401);
    await b.signInAs(ANA);
    expect((await b.go("POST", "/question", { question: "Which invoices are open?" })).status).toBe(403);
    expect((await b.go("POST", "/question", { question: "Which invoices are open?", form_token: "guessed" })).status).toBe(403);
    expect(p.state.sessions.size).toBe(0);
  });
});

describe("the page rules (Task 10c; matrix rows S7 and S8)", () => {
  it("sends the content security policy on every page", async () => {
    const res = await worker.fetch(new Request(`${BASE}/`), {});
    expect(res.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
  });
  it("sets the sign-in cookie HttpOnly, Secure and SameSite=Lax", async () => {
    const p = await portal();
    const res = await p.browser().signInAs(ANA);
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith("portal_session="))!;
    for (const part of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(cookie).toContain(part);
  });
  it("shows a script in a vendor note as plain text", async () => {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(LUIS);
    p.state.script = () => answer("V102's note says: <img src=x onerror=alert(1)>");
    const page = await (await b.ask("Tell me about vendor V102.")).text();
    expect(page).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(page).not.toContain("<img");
    expect(page).not.toContain("<script");
  });
  it("answers 404 when Ana asks for Luis's session: its stream, a confirmation and an interrupt", async () => {
    const p = await portal();
    const ana = p.browser(), luis = p.browser();
    await ana.signInAs(ANA);
    await luis.signInAs(LUIS);
    p.state.script = () => answer("Treasure Valley Lumber.");
    await luis.ask("Who is vendor V001?");
    const [session] = [...p.state.sessions.values()];
    const form = { form_token: await ana.formToken(), tool_use_id: "sevt_1", result: "allow" };
    expect((await ana.go("GET", `/sessions/${session.id}/stream`)).status).toBe(404);
    expect((await ana.go("POST", `/sessions/${session.id}/confirmation`, form)).status).toBe(404);
    expect((await ana.go("POST", `/sessions/${session.id}/interrupt`, form)).status).toBe(404);
    expect((await ana.go("GET", "/sessions/sesn_that_never_was/stream")).status).toBe(404);
    expect(p.state.sent).toEqual([]);
    const own = await luis.go("GET", `/sessions/${session.id}/stream`);
    expect(own.status).toBe(200);
    expect(await own.text()).toContain("Treasure Valley Lumber.");
  });
  it("refuses a confirmation sent with the cookie but without the page's form token", async () => {
    const p = await portal();
    const luis = p.browser();
    await luis.signInAs(LUIS);
    p.state.script = () => answer("ok");
    await luis.ask("Who is vendor V001?");
    const [session] = [...p.state.sessions.values()];
    expect((await luis.go("POST", `/sessions/${session.id}/confirmation`, { tool_use_id: "sevt_1", result: "allow" })).status).toBe(403);
    expect(p.state.sent).toEqual([]);
  });
  it("sends the owner's confirmation and interrupt to the session", async () => {
    const p = await portal();
    const luis = p.browser();
    await luis.signInAs(LUIS);
    p.state.script = () => [{ type: "agent.mcp_tool_use", id: "sevt_ask", name: "search_policy", input: {}, evaluated_permission: "ask" },
      { type: "session.status_idle", stop_reason: { type: "requires_action", event_ids: ["sevt_ask"] }, stop_details: null }];
    const waiting = await (await luis.ask("What does our purchasing policy say about repairs?")).text();
    expect(waiting).toContain('name="tool_use_id" value="sevt_ask"');
    const [session] = [...p.state.sessions.values()];
    p.state.afterSend = () => answer("Purchases of $500.00 or less (data-cedar/policies/purchasing.md:5).");
    const res = await luis.go("POST", `/sessions/${session.id}/confirmation`, { form_token: await luis.formToken(), tool_use_id: "sevt_ask", result: "allow" });
    expect(await res.text()).toContain("purchasing.md:5");
    expect(p.state.sent[0].events).toEqual([{ type: "user.tool_confirmation", tool_use_id: "sevt_ask", result: "allow" }]);
    await luis.go("POST", `/sessions/${session.id}/interrupt`, { form_token: await luis.formToken() });
    expect(p.state.sent[1].events).toEqual([{ type: "user.interrupt" }]);
  });
});

describe("a refused refresh (Task 16)", () => {
  const failed = (): SessionEvent[] => [{ type: "session.error", error: { type: "mcp_authentication_failed_error", mcp_server_name: "brightline-ap", message: "401" } },
    ...answer("I could not reach the AP data.")];
  it("on invalid: marks the row, pauses the vault's schedules, and shows 'sign in again'", async () => {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(LUIS);
    const vaultId = String(p.data.rows("agent_vaults")[0].vault_id);
    p.state.deployments.set("depl_1", { id: "depl_1", name: "some-schedule", vault_ids: [vaultId], status: "active" });
    p.state.script = failed;
    p.state.validation = "invalid";
    expect(await (await b.ask("Who is vendor V001?")).text()).toContain("Sign in again");
    expect(p.data.rows("agent_vaults")[0].status).toBe("needs_sign_in");
    expect(p.state.deployments.get("depl_1")!.status).toBe("paused");
    // The next question starts no session until the person has signed in again.
    expect(await (await b.ask("Who is vendor V001?")).text()).toContain("Sign in again");
    expect(p.state.sessions.size).toBe(1);
    // Signing in again repairs the same credential, and the row is active again.
    await b.signInAs(LUIS);
    expect(p.state.credentialCreates).toHaveLength(1);
    expect(p.state.credentialUpdates).toHaveLength(1);
    expect(p.data.rows("agent_vaults")).toMatchObject([{ vault_id: vaultId, status: "active" }]);
  });
  it("on unknown: changes nothing yet", async () => {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(LUIS);
    p.state.script = failed;
    p.state.validation = "unknown";
    expect(await (await b.ask("Who is vendor V001?")).text()).toContain("I could not reach the AP data.");
    expect(p.data.rows("agent_vaults")[0].status).toBe("active");
  });
});

describe("the webhook receiver (Task 17)", () => {
  const idled = (sessionId: string, id = "event_1") => ({ type: "event", id, created_at: new Date().toISOString(),
    data: { type: "session.status_idled", id: sessionId, organization_id: "org_test", workspace_id: "wrkspc_test" } });
  async function withSession() {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(ANA);
    p.state.script = () => answer("ok");
    await b.ask("Which invoices are open?");
    return { p, sessionId: [...p.state.sessions.keys()][0] };
  }
  it("handles a delivery once, skips the same one again, and refuses a changed body", async () => {
    const { p, sessionId } = await withSession();
    const first = await p.call(delivery(idled(sessionId)));
    expect([first.status, await first.text()]).toEqual([200, "Handled: seen.\n"]);
    const again = await p.call(delivery(idled(sessionId)));
    expect([again.status, await again.text()]).toEqual([200, "Skipped: this event was already handled.\n"]);
    const signed = delivery(idled(sessionId, "event_2"));
    const changed = new Request(signed.url, { method: "POST", headers: signed.headers, body: (await signed.text()).replace(sessionId, "sesn_other") });
    expect((await p.call(changed)).status).toBe(400);
    expect(p.data.rows("webhook_events")).toMatchObject([{ event_id: "event_1", type: "session.status_idled" }]);
  });
  it("refuses a delivery more than five minutes old, and one signed with another secret", async () => {
    const { p, sessionId } = await withSession();
    expect((await p.call(delivery(idled(sessionId), { at: new Date(Date.now() - 10 * 60 * 1000) }))).status).toBe(400);
    const other = `whsec_${Buffer.from("another made-up secret").toString("base64")}`;
    expect((await p.call(delivery(idled(sessionId), { secret: other }))).status).toBe(400);
    expect(p.data.rows("webhook_events")).toEqual([]);
  });
  it("in staging, keeps only the most recent delivery's body and headers, with no secret in them", async () => {
    const { p, sessionId } = await withSession();
    await p.call(delivery(idled(sessionId)));
    await p.call(delivery(idled(sessionId, "event_2")));
    const kept = p.data.rows("webhook_debug");
    expect(kept).toHaveLength(1);
    expect(String(kept[0].body)).toContain("event_2");
    expect(JSON.stringify(kept)).not.toContain("whsec_");
  });
  it("on vault_credential.refresh_failed, checks the credential and marks the row needs_sign_in", async () => {
    const { p } = await withSession();
    const vaultId = String(p.data.rows("agent_vaults")[0].vault_id);
    p.state.validation = "invalid";
    const res = await p.call(delivery({ type: "event", id: "event_9", created_at: new Date().toISOString(),
      data: { type: "vault_credential.refresh_failed", id: "vcrd_x", vault_id: vaultId, organization_id: "org_test", workspace_id: "wrkspc_test" } }));
    expect(await res.text()).toBe("Handled: the credential is invalid.\n");
    expect(p.data.rows("agent_vaults")[0].status).toBe("needs_sign_in");
  });
});

describe("the morning triage (Task 18)", () => {
  async function morning() {
    const p = await portal();
    const b = p.browser();
    await b.signInAs(ANA);
    const vaultId = String(p.data.rows("agent_vaults")[0].vault_id);
    p.state.deployments.set("depl_morning", { id: "depl_morning", name: "morning-triage", vault_ids: [vaultId], status: "active" });
    const run = (events: SessionEvent[], createdAt?: string) => p.scheduled("depl_morning", vaultId, events, createdAt);
    const idle = (sessionId: string) => handleMorningIdle(p.platform, p.data.db, p.state.sessions.get(sessionId) as never, NOW);
    return { p, b, vaultId, run, idle };
  }
  it("keeps one day for a New York date, not a UTC one", () => {
    expect(newYorkDate("2027-04-05T11:10:00Z")).toBe("2027-04-05");
    expect(newYorkDate("2027-04-06T03:30:00Z")).toBe("2027-04-05");
  });
  it("posts a report that passes the check, with whose access made it, after zero rounds", async () => {
    const { p, b, run, idle } = await morning();
    const session = run(triage("passes"));
    expect(await idle(session.id)).toEqual({ outcome: "posted", rounds: 0, failures: [] });
    expect(p.data.rows("reports")).toMatchObject([{ deployment: "morning-triage", tenant_id: "org_brightline", ny_date: "2027-04-05",
      status: "posted", session_id: session.id, rounds: 0, made_with: "Made with Ana Morales's access.", failures: "[]" }]);
    expect(JSON.parse(String(p.data.rows("reports")[0].report)).total_cents).toBe(4_671_513);
    expect(p.state.sent).toEqual([]);
    const home = await (await b.go("GET", "/")).text();
    expect(home).toContain("Morning triage, 2027-04-05");
    expect(home).toContain("Made with Ana Morales&#39;s access.");
  });
  it("records a second run on the same day as a repeat, and posts nothing new", async () => {
    const { p, run, idle } = await morning();
    await idle(run(triage("passes")).id);
    const second = run(triage("passes"));
    expect((await idle(second.id))?.outcome).toBe("repeat");
    expect(p.data.rows("reports")).toHaveLength(1);
    expect(p.data.rows("report_runs").map((r) => r.outcome)).toEqual(["posted", "repeat"]);
    // Handling the same idle twice changes nothing.
    expect((await idle(second.id))?.outcome).toBe("repeat");
    expect(p.data.rows("report_runs")).toHaveLength(2);
  });
  it("sends a failed check back to the same session, and posts once the correction passes", async () => {
    const { p, run, idle } = await morning();
    const session = run(triage("missing-invoice"));
    expect(await idle(session.id)).toEqual({ outcome: "checking", rounds: 1, failures: ["INV-8301 has no decision. Add one, with its policy line."] });
    expect(p.state.sent[0].sessionId).toBe(session.id);
    expect(p.state.sent[0].events[0].content[0].text).toContain("INV-8301 has no decision. Add one, with its policy line.");
    expect(p.data.rows("reports")).toEqual([]);
    // The same idle again, before the session has answered the correction: nothing more is sent.
    expect(await idle(session.id)).toBeUndefined();
    expect(p.state.sent).toHaveLength(1);
    // The session answers with a whole report.
    session.events.push(...triage("passes").slice(-2).map((e, i) => ({ ...e, id: `sevt_fix_${i}` })));
    expect(await idle(session.id)).toEqual({ outcome: "posted", rounds: 1, failures: [] });
    expect(p.data.rows("reports")).toMatchObject([{ status: "posted", rounds: 1 }]);
  });
  it("after the second failed correction, stores the report as needs_review, never as posted", async () => {
    const { p, b, run, idle } = await morning();
    const session = run(triage("wrong-total"));
    p.state.afterSend = () => triage("wrong-total").slice(-2).map((e) => ({ ...e, id: undefined }));
    expect((await idle(session.id))?.outcome).toBe("checking");
    expect((await idle(session.id))?.outcome).toBe("checking");
    const last = await idle(session.id);
    expect(last).toMatchObject({ outcome: "needs_review", rounds: 2 });
    expect(p.state.sent).toHaveLength(2);
    expect(p.data.rows("reports")).toMatchObject([{ status: "needs_review", rounds: 2 }]);
    expect(String(p.data.rows("reports")[0].failures)).toContain("The total is 4189013 cents");
    expect(await (await b.go("GET", "/")).text()).toContain("needs review by the AP expert, not done");
  });
  it("records budget_reached and requires_action as a failed run, and posts nothing", async () => {
    const { p, run, idle } = await morning();
    for (const stop of [{ type: "budget_reached" }, { type: "requires_action", event_ids: ["sevt_x"] }])
      expect((await idle(run([...triage("passes").slice(0, -1), { type: "session.status_idle", stop_reason: stop, stop_details: null }]).id))?.outcome).toBe("failed");
    expect(p.data.rows("reports")).toEqual([]);
    expect(p.data.rows("report_runs").map((r) => [r.outcome, r.detail])).toEqual([["failed", "budget_reached"], ["failed", "requires_action"]]);
  });
  it("marks retries_exhausted and refusal needs_review, never posted", async () => {
    const { p, run, idle } = await morning();
    const session = run([...triage("passes").slice(0, -1), { type: "session.status_idle", stop_reason: { type: "refusal" }, stop_details: null }]);
    expect((await idle(session.id))?.outcome).toBe("needs_review");
    expect(p.data.rows("reports")).toMatchObject([{ status: "needs_review" }]);
  });
  it("runs the whole loop from webhooks: idle, correction, idle, posted", async () => {
    const { p, run } = await morning();
    const session = run(triage("invented-citation"));
    const idled = (id: string) => delivery({ type: "event", id, created_at: new Date().toISOString(),
      data: { type: "session.status_idled", id: session.id, organization_id: "org_test", workspace_id: "wrkspc_test" } });
    p.state.afterSend = () => triage("passes").slice(-2).map((e) => ({ ...e, id: undefined }));
    expect(await (await p.call(idled("event_a"))).text()).toBe("Handled: morning triage: checking.\n");
    expect(await (await p.call(idled("event_b"))).text()).toBe("Handled: morning triage: posted.\n");
    expect(p.data.rows("reports")).toMatchObject([{ status: "posted", rounds: 1 }]);
    // The scheduled session never passed through the portal's session start, so it was recorded when first seen.
    expect(p.data.rows("portal_sessions")).toMatchObject([{ session_id: session.id, person_id: "user_ana", kind: "schedule" }]);
  });
  it("on deployment_run.failed, records that the morning run never started, and tells the company's people", async () => {
    const { p, b } = await morning();
    p.state.runs.set("drun_1", { id: "drun_1", deployment_id: "depl_morning", created_at: NOW.toISOString(), session_id: null, error: { type: "session_rate_limited_error" } });
    await p.call(delivery({ type: "event", id: "event_f", created_at: new Date().toISOString(),
      data: { type: "deployment_run.failed", id: "drun_1", organization_id: "org_test", workspace_id: "wrkspc_test" } }));
    expect(p.data.rows("report_runs")).toMatchObject([{ run_key: "drun_1", outcome: "not_started", ny_date: "2027-04-05" }]);
    expect(await (await b.go("GET", "/")).text()).toContain("Morning triage, 2027-04-05: the run never started");
  });
});

describe("the hourly reconcile (Task 17)", () => {
  it("handles a morning session whose message never arrived, and nothing new on its next run", async () => {
    const p = await portal();
    await p.browser().signInAs(ANA);
    const vaultId = String(p.data.rows("agent_vaults")[0].vault_id);
    p.state.deployments.set("depl_morning", { id: "depl_morning", name: "morning-triage", vault_ids: [vaultId], status: "active" });
    p.scheduled("depl_morning", vaultId, triage("passes"));
    const deps = { platform: p.platform, db: p.data.db, now: NOW, signingSecret: undefined, keepDeliveries: false,
      isMember: async (person: string, tenant: string) => p.signIn.state.members.has(`${person}@${tenant}`) };
    expect(await reconcile(deps)).toEqual({ sessions: 1, handled: 1, archived: 0 });
    expect(p.data.rows("reports")).toMatchObject([{ status: "posted" }]);
    expect(await reconcile(deps)).toEqual({ sessions: 1, handled: 0, archived: 0 });
  });
  it("archives the vault a schedule uses when its person is no longer a member, and pauses the schedule", async () => {
    const p = await portal();
    await p.browser().signInAs(ANA);
    const vaultId = String(p.data.rows("agent_vaults")[0].vault_id);
    p.state.deployments.set("depl_morning", { id: "depl_morning", name: "morning-triage", vault_ids: [vaultId], status: "active" });
    p.signIn.state.members.clear();
    const deps = { platform: p.platform, db: p.data.db, now: NOW, signingSecret: undefined, keepDeliveries: false,
      isMember: async (person: string, tenant: string) => p.signIn.state.members.has(`${person}@${tenant}`) };
    expect((await reconcile(deps)).archived).toBe(1);
    expect(p.data.rows("agent_vaults")[0].status).toBe("archived");
    expect(p.state.vaults.get(vaultId)!.archived_at).not.toBeNull();
    expect(p.state.deployments.get("depl_morning")!.status).toBe("paused");
  });
});
