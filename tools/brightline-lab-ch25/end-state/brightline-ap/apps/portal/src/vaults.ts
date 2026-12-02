// A vault for each person at each company (Lab 23, Tasks 10a and 16; 23.10, F4).
// The portal puts a person's tokens into their vault and keeps none: a token lives only in the memory of
// the function that passes it on, and no log line or table holds one.
import type { Person } from "./id-token.ts";
import type { Platform } from "./platform.ts";
import type { Store, VaultRow } from "./store.ts";

export type Tokens = { accessToken: string; refreshToken: string; expiresAt: string };
export type VaultSettings = {
  /** The connector's address: the credential is matched to the connector by it. */
  resource: string;
  tokenEndpoint: string;
  clientId: string;
  clientSecret: string;
  scope: string;
};

/** After a sign-in: make the person's vault for that company, or, if they have one that is not archived,
 *  put the new secret values into its existing credential. A second credential for the same address would
 *  be refused with a 409 (F4). Either way the row ends up active. */
export async function keepTokens(platform: Platform, db: Store, who: Person, t: Tokens, s: VaultSettings, now: Date): Promise<VaultRow> {
  const at = now.toISOString();
  const row = await db.vaultFor(who.person, who.company);
  if (row) {
    await platform.vaults.credentials.update(row.credential_id, {
      vault_id: row.vault_id,
      auth: {
        type: "mcp_oauth", access_token: t.accessToken, expires_at: t.expiresAt,
        refresh: { refresh_token: t.refreshToken, token_endpoint_auth: { type: "client_secret_post", client_secret: s.clientSecret } },
      },
    });
    await db.setVaultStatus(row.vault_id, "active", at);
    return { ...row, status: "active", updated_at: at };
  }
  const vault = await platform.vaults.create({
    display_name: `${who.name} at ${who.company}`,
    metadata: { person_id: who.person, tenant_id: who.company, person_name: who.name },
  });
  const credential = await platform.vaults.credentials.create(vault.id, {
    auth: {
      type: "mcp_oauth", mcp_server_url: s.resource, access_token: t.accessToken, expires_at: t.expiresAt,
      refresh: {
        token_endpoint: s.tokenEndpoint, client_id: s.clientId, scope: s.scope, refresh_token: t.refreshToken,
        token_endpoint_auth: { type: "client_secret_post", client_secret: s.clientSecret },
      },
    },
  });
  const made: VaultRow = {
    person_id: who.person, tenant_id: who.company, vault_id: vault.id, credential_id: credential.id,
    status: "active", updated_at: at, email: who.email,
  };
  await db.addVault(made);
  return made;
}

/** Pause every schedule whose vault list includes this vault (Tasks 12 and 16). Returns how many. */
export async function pauseSchedulesUsing(platform: Platform, vaultId: string): Promise<number> {
  let paused = 0;
  for await (const d of platform.deployments.list({ status: "active" }))
    if (d.vault_ids.includes(vaultId)) { await platform.deployments.pause(d.id); paused++; }
  return paused;
}

/** After a session reports mcp_authentication_failed_error, or a refresh_failed webhook (Task 16): ask the
 *  platform to check the credential. `invalid` means the person must sign in again: the row is marked, and
 *  any schedule that uses the vault is paused. `unknown` means wait: nothing changes yet. */
export async function checkVault(platform: Platform, db: Store, row: VaultRow, now: Date): Promise<"valid" | "invalid" | "unknown"> {
  const result = await platform.vaults.credentials.mcpOAuthValidate(row.credential_id, { vault_id: row.vault_id });
  const status = result.status === "valid" || result.status === "invalid" ? result.status : "unknown";
  if (status === "invalid") {
    await db.setVaultStatus(row.vault_id, "needs_sign_in", now.toISOString());
    await pauseSchedulesUsing(platform, row.vault_id);
  }
  return status;
}

/** A person or a company left (Tasks 12 and 17): the platform keeps the vault, and no session can use it again. */
export async function archiveVault(platform: Platform, db: Store, row: VaultRow, now: Date): Promise<void> {
  await pauseSchedulesUsing(platform, row.vault_id);
  await platform.vaults.archive(row.vault_id);
  await db.setVaultStatus(row.vault_id, "archived", now.toISOString());
}
