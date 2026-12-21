-- The extraction's gates (Lab 25, Tasks 3 and 4).
-- gate: the first gate that stopped an answer: 'stop reason', 'schema' or 'values'. Empty for an ok, and for a
-- call that failed before any gate. One row holds one gate, so the report counts each invoice once.
ALTER TABLE invoice_extractions ADD COLUMN gate TEXT NOT NULL DEFAULT '';
-- known_records: the vendor ids and purchase order numbers a company has, for the value checks. The model
-- did not write them. TODO(editor): nothing fills this table yet, and no page says how the portal's code
-- reads Brightline's vendors and purchase orders, which live in the connector's database.
CREATE TABLE known_records (
  tenant_id TEXT NOT NULL,
  kind      TEXT NOT NULL CHECK (kind IN ('vendor', 'purchase_order')),
  record_id TEXT NOT NULL,
  PRIMARY KEY (tenant_id, kind, record_id)
);
