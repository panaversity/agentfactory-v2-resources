interface Env {
  AP_WORKER: DurableObjectNamespace<import("./worker").ApWorker>;
  LEDGER: DurableObjectNamespace<import("./ledger").Ledger>;
  RECORDS: DurableObjectNamespace<import("./db").Records>;
  MODEL: string;
  APPROVAL_SECRET: string;
  BASE_URL?: string;
  DATABASE_URL?: string;
}
declare module "*.sql" { const text: string; export default text; }
