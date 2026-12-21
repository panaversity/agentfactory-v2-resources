-- The portal's own data, in the portal's own D1 database (Lab 23, Task 9). Never the sign-in server's.
-- One row for each person's vault at one company. The portal never stores a token: the vault holds it (23.10).
-- status: active, needs_sign_in (a refused refresh, Task 16) or archived (the person or the company left, Task 12).
CREATE TABLE agent_vaults (
  person_id     TEXT NOT NULL,   -- the ID token's sub
  tenant_id     TEXT NOT NULL,   -- the ID token's tenant, such as org_brightline
  vault_id      TEXT NOT NULL PRIMARY KEY,
  credential_id TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('active', 'needs_sign_in', 'archived')),
  updated_at    TEXT NOT NULL,
  email         TEXT NOT NULL    -- so the lab's scripts can find a test person's row (npm run vault:check)
);
-- One row that is not archived for each person and company.
CREATE UNIQUE INDEX agent_vaults_one_active ON agent_vaults (person_id, tenant_id) WHERE status != 'archived';
