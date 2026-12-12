// Lab 38, Task 3: the Pi Durable adapter. The ApWorker object (ap-worker.ts) is the conversation; this file
// fills in the port for it. Nothing outside src/runtime/ knows it is Pi.
import type { RuntimeAdapter } from "../port";

export function piAdapter(env: Env): RuntimeAdapter {
  return {
    name: "pi-durable",
    capabilities: {
      toolsFromRegistry: "guaranteed",   // src/tools, mapped from Zod in ap-worker.ts
      authorizeBeforeTools: "guaranteed", // ApWorker.guard() calls authorize() before every tool
      durableWaits: "measured",          // Labs 33 and 34: approval waits survive eviction (tests/failure.test.ts)
      crashResume: "measured",           // Lab 33: a crash after posting does not post twice
      usageReported: "guaranteed",       // every recorded call writes a usage row
    },
    async run({ conversation, message }) {
      const w: any = env.AP_WORKER.getByName(conversation);
      await w.submit(message, conversation);
      const done = await w.wait(conversation);
      return { text: String(done.text ?? ""), usage: (await w.usage()).map((u: any) => ({ input: u.input, output: u.output })) };
    },
  };
}
