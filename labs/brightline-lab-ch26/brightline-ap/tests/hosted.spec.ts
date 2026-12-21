// The hosted worker's offline tests (Lab 23): the one place a session is created, and the morning triage's
// check with its four saved sets of events. No model, no network, no key.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkTriage, feedbackMessage, readReport, toolResults, wasReturned, type SessionEvent } from "../src/hosted/check-triage.ts";
import { BUDGET_CENTS, startPersonSession, startTestSession, type PlatformClient, type PortalSessionRow, type SessionCreate } from "../src/hosted/start-session.ts";
import { TRIAGE_REPORT_SCHEMA } from "../src/hosted/triage-report-schema.ts";

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/triage/${name}.json`, "utf8")) as SessionEvent[];

describe("the morning triage's check (Task 18)", () => {
  it("passes a report that decides every open invoice, cites returned lines and adds up", () => {
    expect(checkTriage(fixture("passes"))).toEqual([]);
  });
  it("fails a report with a missing invoice, and names it", () => {
    expect(checkTriage(fixture("missing-invoice"))).toEqual(["INV-8301 has no decision. Add one, with its policy line."]);
  });
  it("fails a citation search_policy never returned in the session", () => {
    const failures = checkTriage(fixture("invented-citation"));
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("docs/policies/payments.md:2");
    expect(failures[0]).toContain("INV-8302");
  });
  it("fails a total that differs from the tool results, added up over both pages", () => {
    expect(checkTriage(fixture("wrong-total"))).toEqual([
      "The total is 4189013 cents, but the 16 open invoices in the tool results add up to 4671513 cents.",
    ]);
  });
  it("reads Brightline's 16 open invoices and $46,715.13 from two pages of tool results", () => {
    const { invoices } = toolResults(fixture("passes"));
    expect(invoices.size).toBe(16);
    expect([...invoices.values()].reduce((a, b) => a + b, 0)).toBe(4_671_513);
  });
  it("fails a report that does not match the schema, before anything else", () => {
    const events = fixture("passes");
    const report = readReport(events) as { decisions: unknown[]; total_cents: number };
    const reply = (value: unknown): SessionEvent[] => [...events.slice(0, -2),
      { type: "agent.message", content: [{ type: "text", text: JSON.stringify(value) }] }, events.at(-1)!];
    expect(checkTriage(reply({ decisions: report.decisions }))[0]).toContain('has no "total_cents"');
    expect(checkTriage(reply({ ...report, decisions: [{ invoice: "INV-8301", decision: "pay now", citation: "x.md:1" }] }))[0]).toContain("must be one of");
    expect(checkTriage(reply({ ...report, decisions: [{ invoice: "INV-8301", decision: "ready", citation: "See the payments policy, line 2" }] }))[0]).toContain("schema");
    expect(checkTriage(events.slice(0, -2))[0]).toContain("no report");
  });
  it("fails an invoice with two decisions", () => {
    const events = fixture("passes");
    const report = readReport(events) as { decisions: unknown[]; total_cents: number };
    const twice = { ...report, decisions: [...report.decisions, report.decisions[0]] };
    const again: SessionEvent[] = [...events.slice(0, -2), { type: "agent.message", content: [{ type: "text", text: JSON.stringify(twice) }] }];
    expect(checkTriage(again)).toEqual(["INV-8301 has 2 decisions. Give it exactly one."]);
  });
  it("accepts a citation with or without the file's folder, inside the lines a passage covered", () => {
    const passages = [{ file: "docs/policies/ap-triage-rules.md", line: 5, line_end: 10 }];
    expect(wasReturned("docs/policies/ap-triage-rules.md:8", passages)).toBe(true);
    expect(wasReturned("ap-triage-rules.md:8", passages)).toBe(true);
    expect(wasReturned("ap-triage-rules.md:11", passages)).toBe(false);
    expect(wasReturned("po-matching.md:8", passages)).toBe(false);
  });
  it("sends the failures back in plain words, never 'try again'", () => {
    const text = feedbackMessage(["INV-8301 has no decision. Add one, with its policy line."]);
    expect(text).toContain("INV-8301 has no decision");
    expect(text).not.toMatch(/try again/i);
  });
  it("keeps the schema's two copies the same", () => {
    expect(JSON.parse(readFileSync("docs/triage-report.schema.json", "utf8"))).toEqual(TRIAGE_REPORT_SCHEMA);
  });
});

function fakeClient() {
  const created: SessionCreate[] = [];
  async function* list(name: string, id: string) { yield { id, name, archived_at: null }; yield { id: `${id}_old`, name, archived_at: "2027-01-01T00:00:00Z" }; }
  const client: PlatformClient = {
    agents: { list: () => list("ap-worker", "agent_1") },
    environments: { list: () => list("ap-sandbox", "env_1") },
    sessions: { create: async (p) => { created.push(p); return { id: `sesn_${created.length}`, vault_ids: p.vault_ids ?? [] }; } },
  };
  return { client, created };
}

describe("the one place a session is created (Tasks 2, 8 and 10b)", () => {
  it("takes the budgets from the worker contract", () => {
    const spec = readFileSync("docs/worker-spec.md", "utf8");
    expect(spec).toMatch(/\| One question \| \$0\.50 \|/);
    expect(spec).toMatch(/\| A review across many invoices \| \$1\.00 \|/);
    expect(BUDGET_CENTS).toEqual({ question: 50, review: 100 });
  });
  it("starts a test session in staging only, with a budget of at most 10 cents", async () => {
    const { client, created } = fakeClient();
    await expect(startTestSession(client, { env: "production", agent: "ap-worker", budgetCents: 5 })).rejects.toThrow("staging only");
    await expect(startTestSession(client, { env: "staging", agent: "ap-worker", budgetCents: 11 })).rejects.toThrow("1 to 10 cents");
    await expect(startTestSession(client, { env: "staging", agent: "ap-worker", budgetCents: 0 })).rejects.toThrow("1 to 10 cents");
    expect(created).toHaveLength(0);
    const sent: SessionCreate[] = [];
    const { session } = await startTestSession(client, { env: "staging", agent: "ap-worker", budgetCents: 5, record: (s) => sent.push(s) });
    expect(session.id).toBe("sesn_1");
    expect(sent[0]).toEqual(created[0]);
    expect(created[0]).toMatchObject({ agent: "agent_1", environment_id: "env_1", budget: { type: "limit", max_list_cost: { amount: "5", currency: "USD" } } });
    expect(created[0].vault_ids).toBeUndefined();
  });
  it("takes at most one vault, and only a test vault for a test person", async () => {
    const { client, created } = fakeClient();
    const base = { env: "staging", agent: "ap-worker", budgetCents: 10, testPeople: ["ana", "luis", "dana", "sam"] };
    await expect(startTestSession(client, { ...base, vault: { id: "vlt_1", metadata: { person_id: "luis" } } })).rejects.toThrow("test: \"true\"");
    await expect(startTestSession(client, { ...base, vault: { id: "vlt_1", metadata: { test: "true", person_id: "marcus" } } })).rejects.toThrow("data/test-people.csv");
    await startTestSession(client, { ...base, vault: { id: "vlt_1", metadata: { test: "true", person_id: "luis" } } });
    expect(created).toHaveLength(1);
    expect(created[0].vault_ids).toEqual(["vlt_1"]);
  });
  it("starts a person's session with exactly one vault and the contract's budget, and records the array it sent", async () => {
    const { client, created } = fakeClient();
    const rows: PortalSessionRow[] = [];
    const o = { person: "user_ana", company: "org_brightline", vaultId: "vlt_ana", message: "Today is Monday, April 5, 2027.\nWhich invoices are due this week?",
      record: async (r: PortalSessionRow) => { rows.push(r); }, now: () => new Date("2027-04-05T13:00:00Z") };
    await startPersonSession(client, { ...o, kind: "question" });
    await startPersonSession(client, { ...o, kind: "review" });
    expect(created[0].vault_ids).toEqual(["vlt_ana"]);
    expect(created[0].budget?.max_list_cost.amount).toBe("50");
    expect(created[1].budget?.max_list_cost.amount).toBe("100");
    expect(created[0].metadata).toEqual({ person_id: "user_ana", tenant_id: "org_brightline", kind: "question" });
    expect(rows[0]).toEqual({ session_id: "sesn_1", person_id: "user_ana", tenant_id: "org_brightline", vault_ids: ["vlt_ana"], kind: "question", created_at: "2027-04-05T13:00:00.000Z" });
    expect(rows[0].vault_ids).toBe(created[0].vault_ids);
  });
  it("has no way to take a budget from its caller, and refuses a run with no vault", async () => {
    const { client, created } = fakeClient();
    const o = { person: "user_ana", company: "org_brightline", message: "q", record: async () => {} };
    // @ts-expect-error a budget is not an option of startPersonSession
    await startPersonSession(client, { ...o, vaultId: "vlt_ana", kind: "question", budgetCents: 5000 });
    expect(created[0].budget?.max_list_cost.amount).toBe("50");
    await expect(startPersonSession(client, { ...o, vaultId: "", kind: "question" })).rejects.toThrow("exactly one vault");
    // @ts-expect-error a run is a question or a review
    await expect(startPersonSession(client, { ...o, vaultId: "vlt_ana", kind: "free" })).rejects.toThrow("question or a review");
  });
  it("stops when the agent's name matches no applied agent", async () => {
    const { client } = fakeClient();
    await expect(startTestSession(client, { env: "staging", agent: "ap-worker-webtest", budgetCents: 5 })).rejects.toThrow("expected one agent named ap-worker-webtest, found 0");
  });
});
