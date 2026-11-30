interface Env {
  AP_WORKER: DurableObjectNamespace<import("./worker").ApWorker>;
  LEDGER: DurableObjectNamespace<import("./ledger").Ledger>;
  RECORDS: DurableObjectNamespace<import("./db").Records>;
  COORDINATOR: DurableObjectNamespace<import("./coordinator").Coordinator>;
  RECONCILE: Workflow<import("./process").ReconcileParams>;
  INVOICES: Queue<import("./webhook").InvoiceEvent>;
  MODEL: string;
  APPROVAL_SECRET: string;
  WEBHOOK_SECRET: string;
  BASE_URL?: string;
  DATABASE_URL?: string;
}
declare module "*.sql" { const text: string; export default text; }
