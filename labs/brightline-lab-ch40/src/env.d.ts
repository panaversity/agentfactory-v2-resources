interface Env {
  AP_WORKER: DurableObjectNamespace<import("./worker").ApWorker>;
  LEDGER: DurableObjectNamespace<import("./ledger").Ledger>;
  RECORDS: DurableObjectNamespace<import("./db").Records>;
  COORDINATOR: DurableObjectNamespace<import("./coordinator").Coordinator>;
  RECONCILE: Workflow<import("./process").ReconcileParams>;
  FILES: R2Bucket;
  DREAMING: Workflow<import("./dreaming").DreamParams>;
  EVALUATE: Workflow<import("./evaluation").EvalParams>;
  INVOICES: Queue<import("./webhook").InvoiceEvent>;
  MODEL: string;
  APPROVAL_SECRET: string;
  WEBHOOK_SECRET: string;
  BASE_URL?: string;
  DATABASE_URL?: string;
  // Lab 38: the vault. One secret per company and service, looked up at the moment of use.
  KEY_LAHORE_FOODS_MODEL?: string;
  KEY_LAHORE_FOODS_PORTAL?: string;
  KEY_ACME_MODEL?: string;
}
declare module "*.sql" { const text: string; export default text; }
