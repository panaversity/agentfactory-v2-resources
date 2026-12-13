-- The extraction step (Lab 24, Task 2): each new invoice's text is read into fields before the 7:10 triage.
-- invoice_inbox: an invoice's text, waiting to be read. read_at is set once the extraction step has read it,
-- so an invoice is read once, and a failed check is never tried again.
CREATE TABLE invoice_inbox (
  tenant_id   TEXT NOT NULL,
  invoice_ref TEXT NOT NULL,   -- the document's own name, such as a file name. Never trusted as an invoice number
  text        TEXT NOT NULL,
  received_at TEXT NOT NULL,
  read_at     TEXT,
  PRIMARY KEY (tenant_id, invoice_ref)
);
-- invoice_extractions: what the step returned for each invoice. status: ok (the reply passed the invoice
-- schema) or needs_review (code would not accept it). A needs_review row waits for the AP expert, and is
-- never shown as done.
CREATE TABLE invoice_extractions (
  tenant_id   TEXT NOT NULL,
  ny_date     TEXT NOT NULL,   -- YYYY-MM-DD in America/New_York: the morning it was read
  invoice_ref TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('ok', 'needs_review')),
  fields      TEXT,            -- the fields as JSON, when the check passed
  reason      TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  PRIMARY KEY (tenant_id, invoice_ref)
);
