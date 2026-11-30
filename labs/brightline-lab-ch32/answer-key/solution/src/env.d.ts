interface Env {
  AP_WORKER: DurableObjectNamespace<import("./pi-worker").ApWorker>;
  SDK_WORKER: DurableObjectNamespace<import("./sdk-worker").SdkWorker>;
  SDK_DURABLE: DurableObjectNamespace<import("./sdk-worker-durable").DurableSdkWorker>;
  LEDGER: DurableObjectNamespace<import("./ledger").Ledger>;
  MODEL: string;
}
