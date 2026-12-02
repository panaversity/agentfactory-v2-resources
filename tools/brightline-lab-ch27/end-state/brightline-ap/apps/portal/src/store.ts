// The portal's own tables, in its own D1 database (migrations/). Every query the portal runs is here.
// No token is ever stored: a vault row holds ids only (23.10).

/** The part of Cloudflare's D1 the portal uses. */
export type D1 = { prepare(sql: string): D1Statement };
export type D1Statement = {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
};

export type VaultRow = {
  person_id: string; tenant_id: string; vault_id: string; credential_id: string;
  status: "active" | "needs_sign_in" | "archived"; updated_at: string; email: string;
};
export type SessionRow = { session_id: string; person_id: string; tenant_id: string; vault_ids: string[]; kind: string; created_at: string };
export type ReportRow = {
  deployment: string; tenant_id: string; ny_date: string; status: "posted" | "needs_review"; session_id: string;
  rounds: number; report: string | null; failures: string; made_with: string; created_at: string;
};
export type RunOutcome = "checking" | "posted" | "needs_review" | "repeat" | "failed" | "not_started";
export type RunRow = { run_key: string; deployment: string; tenant_id: string; ny_date: string; rounds: number; outcome: RunOutcome; detail: string; updated_at: string };

export type InboxRow = { tenant_id: string; invoice_ref: string; text: string; received_at: string; read_at: string | null };
/** `gate` is the first gate that stopped the answer (Lab 25, Task 4): "stop reason", "schema" or "values". It is empty for an ok, and for a call that failed before any gate. */
export type ExtractionRow = { tenant_id: string; ny_date: string; invoice_ref: string; status: "ok" | "needs_review"; gate: string; fields: string | null; reason: string; created_at: string };

export function store(db: D1) {
  const q = (sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values);
  return {
    // --- agent_vaults -------------------------------------------------------------------------
    /** The person's one vault for this company that is not archived. */
    vaultFor: (person: string, tenant: string) =>
      q("SELECT * FROM agent_vaults WHERE person_id = ?1 AND tenant_id = ?2 AND status != 'archived'", person, tenant).first<VaultRow>(),
    vaultById: (vaultId: string) => q("SELECT * FROM agent_vaults WHERE vault_id = ?1", vaultId).first<VaultRow>(),
    addVault: (r: VaultRow) =>
      q("INSERT INTO agent_vaults (person_id, tenant_id, vault_id, credential_id, status, updated_at, email) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        r.person_id, r.tenant_id, r.vault_id, r.credential_id, r.status, r.updated_at, r.email).run(),
    setVaultStatus: (vaultId: string, status: VaultRow["status"], at: string) =>
      q("UPDATE agent_vaults SET status = ?2, updated_at = ?3 WHERE vault_id = ?1", vaultId, status, at).run(),

    // --- portal_sessions ----------------------------------------------------------------------
    addSession: (r: SessionRow) =>
      q("INSERT OR IGNORE INTO portal_sessions (session_id, person_id, tenant_id, vault_ids, kind, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        r.session_id, r.person_id, r.tenant_id, JSON.stringify(r.vault_ids), r.kind, r.created_at).run(),
    /** The session, only if this person started it for this company (23.12). */
    async ownedSession(sessionId: string, person: string, tenant: string): Promise<SessionRow | null> {
      const row = await q("SELECT * FROM portal_sessions WHERE session_id = ?1 AND person_id = ?2 AND tenant_id = ?3", sessionId, person, tenant)
        .first<Omit<SessionRow, "vault_ids"> & { vault_ids: string }>();
      return row ? { ...row, vault_ids: JSON.parse(row.vault_ids) as string[] } : null;
    },
    async knowsSession(sessionId: string): Promise<boolean> {
      return (await q("SELECT session_id FROM portal_sessions WHERE session_id = ?1", sessionId).first()) !== null;
    },

    // --- webhook_events, webhook_debug --------------------------------------------------------
    /** Records the event id. False means it was already there: a repeat. */
    async firstTime(eventId: string, type: string, at: string): Promise<boolean> {
      if (await q("SELECT event_id FROM webhook_events WHERE event_id = ?1", eventId).first()) return false;
      await q("INSERT OR IGNORE INTO webhook_events (event_id, type, received_at) VALUES (?1, ?2, ?3)", eventId, type, at).run();
      return true;
    },
    keepDelivery: (body: string, headers: Record<string, string>, at: string) =>
      q("INSERT OR REPLACE INTO webhook_debug (id, body, headers, received_at) VALUES (1, ?1, ?2, ?3)", body, JSON.stringify(headers), at).run(),

    // --- reports, report_runs -----------------------------------------------------------------
    report: (deployment: string, tenant: string, nyDate: string) =>
      q("SELECT * FROM reports WHERE deployment = ?1 AND tenant_id = ?2 AND ny_date = ?3", deployment, tenant, nyDate).first<ReportRow>(),
    addReport: (r: ReportRow) =>
      q("INSERT INTO reports (deployment, tenant_id, ny_date, status, session_id, rounds, report, failures, made_with, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        r.deployment, r.tenant_id, r.ny_date, r.status, r.session_id, r.rounds, r.report, r.failures, r.made_with, r.created_at).run(),
    async latestReports(tenant: string, limit = 5): Promise<ReportRow[]> {
      return (await q("SELECT * FROM reports WHERE tenant_id = ?1 ORDER BY ny_date DESC LIMIT ?2", tenant, limit).all<ReportRow>()).results;
    },
    run: (runKey: string) => q("SELECT * FROM report_runs WHERE run_key = ?1", runKey).first<RunRow>(),
    setRun: (r: RunRow) =>
      q("INSERT OR REPLACE INTO report_runs (run_key, deployment, tenant_id, ny_date, rounds, outcome, detail, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        r.run_key, r.deployment, r.tenant_id, r.ny_date, r.rounds, r.outcome, r.detail, r.updated_at).run(),
    async latestRuns(tenant: string, limit = 5): Promise<RunRow[]> {
      return (await q("SELECT * FROM report_runs WHERE tenant_id = ?1 ORDER BY updated_at DESC LIMIT ?2", tenant, limit).all<RunRow>()).results;
    },
    // --- invoice_inbox, invoice_extractions (Lab 24, Task 2) ----------------------------------
    async unreadInvoices(): Promise<InboxRow[]> {
      return (await q("SELECT * FROM invoice_inbox WHERE read_at IS NULL ORDER BY tenant_id, invoice_ref").all<InboxRow>()).results;
    },
    addInboxInvoice: (r: InboxRow) =>
      q("INSERT OR IGNORE INTO invoice_inbox (tenant_id, invoice_ref, text, received_at, read_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        r.tenant_id, r.invoice_ref, r.text, r.received_at, r.read_at).run(),
    markInvoiceRead: (tenant: string, ref: string, at: string) =>
      q("UPDATE invoice_inbox SET read_at = ?3 WHERE tenant_id = ?1 AND invoice_ref = ?2", tenant, ref, at).run(),
    addExtraction: (r: ExtractionRow) =>
      q("INSERT OR IGNORE INTO invoice_extractions (tenant_id, ny_date, invoice_ref, status, gate, fields, reason, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        r.tenant_id, r.ny_date, r.invoice_ref, r.status, r.gate, r.fields, r.reason, r.created_at).run(),
    /** Brightline's records for the value checks (Lab 25, Task 3): the vendor ids and purchase order numbers a company has. */
    async knownRecords(tenant: string): Promise<{ vendorIds: Set<string>; poNumbers: Set<string> }> {
      const rows = (await q("SELECT kind, record_id FROM known_records WHERE tenant_id = ?1", tenant).all<{ kind: string; record_id: string }>()).results;
      return { vendorIds: new Set(rows.filter((r) => r.kind === "vendor").map((r) => r.record_id)), poNumbers: new Set(rows.filter((r) => r.kind === "purchase_order").map((r) => r.record_id)) };
    },
    addKnownRecord: (tenant: string, kind: "vendor" | "purchase_order", id: string) =>
      q("INSERT OR IGNORE INTO known_records (tenant_id, kind, record_id) VALUES (?1, ?2, ?3)", tenant, kind, id).run(),
    /** The company's extractions of its newest morning. */
    async latestExtractions(tenant: string): Promise<ExtractionRow[]> {
      return (await q("SELECT * FROM invoice_extractions WHERE tenant_id = ?1 AND ny_date = (SELECT MAX(ny_date) FROM invoice_extractions WHERE tenant_id = ?1) ORDER BY invoice_ref", tenant)
        .all<ExtractionRow>()).results;
    },
  };
}
export type Store = ReturnType<typeof store>;
