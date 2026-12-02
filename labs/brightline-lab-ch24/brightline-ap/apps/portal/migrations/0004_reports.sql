-- The morning triage's state between runs (Task 18, 23.16).
-- reports: one report for each schedule, company and New York date. A second run on the same day is a repeat.
-- status: posted (the check passed) or needs_review (it still failed after two corrections, or the run ended
-- with retries_exhausted or refusal). A needs_review report is for the AP expert, never shown as done.
CREATE TABLE reports (
  deployment TEXT NOT NULL,
  tenant_id  TEXT NOT NULL,
  ny_date    TEXT NOT NULL,   -- YYYY-MM-DD in America/New_York
  status     TEXT NOT NULL CHECK (status IN ('posted', 'needs_review')),
  session_id TEXT NOT NULL,
  rounds     INTEGER NOT NULL,
  report     TEXT,            -- the report as JSON, when the session gave one
  failures   TEXT NOT NULL,   -- the check's failures as a JSON list, empty when posted
  made_with  TEXT NOT NULL,   -- "Made with Ana Morales's access."
  created_at TEXT NOT NULL,
  PRIMARY KEY (deployment, tenant_id, ny_date)
);
-- report_runs: one row for each run of a schedule. run_key is the session's id, or the deployment run's id
-- when the run started no session. outcome: checking (a correction was sent), posted, needs_review, repeat,
-- failed (budget_reached or requires_action) or not_started (deployment_run.failed).
CREATE TABLE report_runs (
  run_key    TEXT NOT NULL PRIMARY KEY,
  deployment TEXT NOT NULL,
  tenant_id  TEXT NOT NULL,
  ny_date    TEXT NOT NULL,
  rounds     INTEGER NOT NULL DEFAULT 0,
  outcome    TEXT NOT NULL CHECK (outcome IN ('checking', 'posted', 'needs_review', 'repeat', 'failed', 'not_started')),
  detail     TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
