interface Env {
  AP_WORKER: DurableObjectNamespace<import("./pi-worker").ApWorker>;
  SDK_WORKER: DurableObjectNamespace<import("./sdk-worker").SdkWorker>;
  LEDGER: DurableObjectNamespace<import("./ledger").Ledger>;
  MODEL: string;
}
