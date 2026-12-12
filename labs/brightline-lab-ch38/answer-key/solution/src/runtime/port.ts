// Lab 38, Task 3: the runtime port. The rest of the worker sees only this interface, never a vendor's package.
// Each capability says how we know it: guaranteed by our own code, measured by the golden set, or declared by the vendor.
export type Evidence = "guaranteed" | "measured" | "declared" | "missing";
export type Capabilities = {
  toolsFromRegistry: Evidence;   // tools come from the one registry in src/tools
  authorizeBeforeTools: Evidence; // every tool call passes authorize() (Chapter 35)
  durableWaits: Evidence;        // a wait for approval survives a restart, with no cost while asleep
  crashResume: Evidence;         // a crash mid-run resumes without repeating a side effect
  usageReported: Evidence;       // every model call's tokens are recorded
};
export type RunInput = { conversation: string; message: string };
export type RawRun = { text: string; usage: { input: number; output: number }[] };

export interface RuntimeAdapter {
  name: string;
  capabilities: Capabilities;
  run(input: RunInput): Promise<RawRun>;
}
