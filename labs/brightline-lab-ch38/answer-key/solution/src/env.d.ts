interface Env {
  AP_WORKER: DurableObjectNamespace<import("./runtime/pi/ap-worker").ApWorker>;
  LEDGER: DurableObjectNamespace<import("./ledger").Ledger>;
  RECORDS: DurableObjectNamespace<import("./db").Records>;
  COORDINATOR: DurableObjectNamespace<import("./coordinator").Coordinator>;
  RECONCILE: Workflow<import("./process").ReconcileParams>;
  FILES: R2Bucket;
  DREAMING: Workflow<import("./dreaming").DreamParams>;
  EVALUATE: Workflow<import("./evaluation").EvalParams>;
  INVOICES: Queue<import("./webhook").InvoiceEvent>;
  HANDOFFS: Queue<import("./bricks/handoff").Handoff>;      // Lab 38
  HANDOFFS_DLQ: Queue<unknown>;                               // Lab 38
  MODEL: string;
  APPROVAL_SECRET: string;
  WEBHOOK_SECRET: string;
  BASE_URL?: string;
  DATABASE_URL?: string;
}
declare module "*.sql" { const text: string; export default text; }
