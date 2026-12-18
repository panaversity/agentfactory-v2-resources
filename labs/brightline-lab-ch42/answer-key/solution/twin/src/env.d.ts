interface Env {
  SITE: DurableObjectNamespace<import("./site").SiteTwin>;
  ENROLLMENT: KVNamespace;
  /** "on" only in tests: lets setClock() say what time it is on the reference day. Never set when deployed. */
  TWIN_TEST_CLOCK?: string;
}
declare module "*.yaml" {
  const text: string;
  export default text;
}
