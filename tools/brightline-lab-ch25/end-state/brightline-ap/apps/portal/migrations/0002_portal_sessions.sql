-- Every session the portal starts, and every scheduled one the hourly reconcile sees (Tasks 9, 10b and 17).
-- vault_ids is the exact array sent to the platform, as JSON (matrix row S3). The stream, confirmation and
-- interrupt routes read this table to check who owns a session (23.12, row S8).
CREATE TABLE portal_sessions (
  session_id TEXT NOT NULL PRIMARY KEY,
  person_id  TEXT NOT NULL,
  tenant_id  TEXT NOT NULL,
  vault_ids  TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('question', 'review', 'schedule')),
  created_at TEXT NOT NULL
);
