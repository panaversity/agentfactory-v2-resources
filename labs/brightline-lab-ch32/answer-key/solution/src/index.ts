// Routes for local runs (`npm run dev`) and the helper scripts. The lab ships this file.
export { Ledger } from "./ledger";
export { ApWorker } from "./pi-worker";
export { SdkWorker } from "./sdk-worker";
export { DurableSdkWorker } from "./sdk-worker-durable";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const [, area, id, action] = url.pathname.split("/");
    const body: any = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    try {
      if (area === "ledger") {
        const l = env.LEDGER.getByName("ledger");
        if (id === "crash") { await l.armCrash(); return Response.json({ armed: true }); }
        return Response.json(await l.report());
      }
      if (area === "c" && id) {
        const w = env.AP_WORKER.getByName(id); // one Durable Object per conversation
        if (action === "submit") return Response.json(await w.submit(body.text, body.operationId));
        if (action === "wait") return Response.json(await w.wait(body.operationId));
        if (action === "status") return Response.json(await w.status());
        if (action === "answer") return Response.json(await w.answer(body.taskId, body.approved, body.by));
        if (action === "usage") return Response.json(await w.usage());
      }
      if (area === "sdk" && id) {
        const s = env.SDK_WORKER.getByName(id);
        if (action === "submit") return Response.json(await s.submit(body.text));
        if (action === "answer") return Response.json(await s.answer(body.approved, body.by));
      }
      return new Response("not found", { status: 404 });
    } catch (e: any) {
      return Response.json({ error: String(e?.message ?? e) }, { status: 500 });
    }
  },
};
