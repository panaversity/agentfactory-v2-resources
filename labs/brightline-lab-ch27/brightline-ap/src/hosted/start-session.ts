// The one place a session is created (Lab 23, Tasks 2, 8 and 10b). scripts/check-agent-config.ts fails if
// any other file calls the platform's session-create method, or if the portal imports startTestSession.
//
// Two functions, for two callers:
//   startTestSession    the lab's own scripts: staging only, at most 10 cents, at most one test vault
//   startPersonSession  the portal: one person, one company, exactly one vault, a budget it takes from
//                       docs/worker-spec.md and never from its caller (23.5, 23.11)
//
// It imports nothing from Node, so the portal's Worker can use it. The platform's client comes in as an
// argument, which is also how the tests give it a fake one.
import type Anthropic from "@anthropic-ai/sdk";

/** What a session create sends. The shape is the pinned SDK's SessionCreateParams. */
export type SessionCreate = Anthropic.Beta.SessionCreateParams;

/** The part of the platform's client this file uses: client.beta of the pinned SDK fits it, and so does a fake. */
export type PlatformClient = {
  agents: { list(): AsyncIterable<{ id: string; name: string; archived_at: string | null }> };
  environments: { list(): AsyncIterable<{ id: string; name: string; archived_at: string | null }> };
  sessions: { create(params: SessionCreate): PromiseLike<{ id: string; vault_ids: string[] }> };
};

/** The worker contract's budgets, in cents (docs/worker-spec.md, "Budget"). tests/hosted.spec.ts fails
 *  if the two ever differ. */
export const BUDGET_CENTS = { question: 50, review: 100 } as const;
export type RunKind = keyof typeof BUDGET_CENTS;

/** A test session's cap: 10 cents (Task 2). */
export const TEST_BUDGET_MAX_CENTS = 10;

/** A budget as the platform takes it: whole cents, as a string, in US dollars. */
export function budgetOf(cents: number): NonNullable<SessionCreate["budget"]> {
  if (!Number.isInteger(cents) || cents < 1) throw new Error("a budget is a whole number of cents, 1 or more");
  return { type: "limit", max_list_cost: { amount: String(cents), currency: "USD" } };
}

/** The id of the one resource with this name that is not archived. */
async function idByName(
  list: AsyncIterable<{ id: string; name: string; archived_at: string | null }>, name: string, what: string,
): Promise<string> {
  const found: string[] = [];
  for await (const r of list) if (r.name === name && r.archived_at === null) found.push(r.id);
  if (found.length !== 1) throw new Error(`expected one ${what} named ${name}, found ${found.length}`);
  return found[0];
}

const message = (text: string) => ({ type: "user.message" as const, content: [{ type: "text" as const, text }] });

export type TestVault = { id: string; metadata: Record<string, string> };

export type TestSessionOptions = {
  /** Only "staging" is accepted. */
  env: string;
  /** The agent's name, such as ap-worker, and the runtime environment's (default ap-sandbox). */
  agent: string;
  environment?: string;
  /** At most 10. */
  budgetCents: number;
  /** At most one vault, and only a test vault for a person in data/test-people.csv (Task 8). */
  vault?: TestVault;
  /** The `person` column of data/test-people.csv. The caller reads the file: this one has no file system. */
  testPeople?: readonly string[];
  /** The first message, if the caller wants it sent with the create. */
  message?: string;
  /** Called with exactly what was sent, before it is sent. */
  record?: (sent: SessionCreate) => void;
};

/** A session for the lab's own scripts. It returns the session and what it sent. */
export async function startTestSession(client: PlatformClient, o: TestSessionOptions) {
  if (o.env !== "staging") throw new Error("startTestSession works in staging only");
  if (!Number.isInteger(o.budgetCents) || o.budgetCents < 1 || o.budgetCents > TEST_BUDGET_MAX_CENTS)
    throw new Error(`a test session's budget is 1 to ${TEST_BUDGET_MAX_CENTS} cents`);
  if (o.vault) {
    const m = o.vault.metadata;
    if (m.test !== "true") throw new Error("startTestSession takes only a vault whose metadata has test: \"true\"");
    if (!m.person_id || !(o.testPeople ?? []).includes(m.person_id))
      throw new Error("startTestSession takes only a test vault for a person in data/test-people.csv");
  }
  const sent: SessionCreate = {
    agent: await idByName(client.agents.list(), o.agent, "agent"),
    environment_id: await idByName(client.environments.list(), o.environment ?? "ap-sandbox", "environment"),
    budget: budgetOf(o.budgetCents),
    metadata: { test: "true" },
    ...(o.vault ? { vault_ids: [o.vault.id] } : {}),
    ...(o.message ? { initial_events: [message(o.message)] } : {}),
  };
  o.record?.(sent);
  const session = await client.sessions.create(sent);
  return { session, sent };
}

/** One row of the portal's portal_sessions table. */
export type PortalSessionRow = {
  session_id: string; person_id: string; tenant_id: string; vault_ids: string[]; kind: string; created_at: string;
};

export type PersonSessionOptions = {
  /** The signed-in person and company, from the portal's own cookie (never from the request). */
  person: string;
  company: string;
  /** Exactly one vault: the person's active one for that company, from agent_vaults. */
  vaultId: string;
  kind: RunKind;
  /** The first message: the date line and the person's question. */
  message: string;
  agent?: string;
  environment?: string;
  /** Writes the row to portal_sessions. */
  record: (row: PortalSessionRow) => Promise<void>;
  now?: () => Date;
};

/** A session for one person at one company (Task 10b). There is no budget option: the budget is the
 *  worker contract's for this kind of run, so no page or request can set one. */
export async function startPersonSession(client: PlatformClient, o: PersonSessionOptions) {
  if (!o.person || !o.company) throw new Error("a session needs a person and a company");
  if (typeof o.vaultId !== "string" || !o.vaultId) throw new Error("a session needs exactly one vault id");
  if (!(o.kind in BUDGET_CENTS)) throw new Error("a run is a question or a review");
  const sent: SessionCreate = {
    agent: await idByName(client.agents.list(), o.agent ?? "ap-worker", "agent"),
    environment_id: await idByName(client.environments.list(), o.environment ?? "ap-sandbox", "environment"),
    budget: budgetOf(BUDGET_CENTS[o.kind]),
    vault_ids: [o.vaultId],
    metadata: { person_id: o.person, tenant_id: o.company, kind: o.kind },
    initial_events: [message(o.message)],
  };
  const session = await client.sessions.create(sent);
  // The row holds the array that was sent, not the vault this function was asked to send (matrix row S3).
  await o.record({
    session_id: session.id, person_id: o.person, tenant_id: o.company, vault_ids: sent.vault_ids ?? [],
    kind: o.kind, created_at: (o.now?.() ?? new Date()).toISOString(),
  });
  return { session, sent };
}
