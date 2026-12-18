// Lab 34 answer key, Steps 3 and 4, and Task 8: the worker delegates, reports and reminds.
import { z } from "zod";
import { CLIENTS } from "../contract";
import { claimStart, processIdFor, processRecord, startOnce } from "../process";

const text = (t: string) => ({ output: [{ type: "text", text: t }] });

export type ReconDeps = {
  env: Env;
  conversation: string;
  /** Write the assignment and its outbox event in one transaction; safe to repeat. */
  assign: (processId: string, client: string, month: string) => void;
  flushOutbox: () => Promise<unknown>;
  crashAt: (point: string) => Promise<void>;
  remind: (inDays: number, invoice: string, id: string) => Promise<string>;
  coordinator: () => any;
  trusted?: () => { tenantId: string; workerId: string; workerVersion: number; correlationId?: string; assignmentId?: string };
};

export function reconTools(d: ReconDeps): any[] {
  const start_reconciliation = {
    name: "start_reconciliation", description: "Start the month-end reconciliation for a client company. Starts it once.",
    parameters: z.object({ client: z.string(), month: z.string() }),
    replay: "safe", // safe: the process ID is stable, and the outbox row is keyed by event ID
    async execute({ client, month }: any) {
      if (!CLIENTS.some((c) => c.id === client)) return text(`refused: ${client} is not a client of this worker`);
      if (!/^\d{4}-\d{2}$/.test(month)) return text(`refused: month must look like 2026-11`);
      if (await d.coordinator().isRevoked()) return text("refused: the worker is revoked");
      const processId = processIdFor(client, month);           // made from the request, never at random
      const t = d.trusted?.();   // Lab 35: the process carries the trusted worker and correlation IDs, not documents
      const r = await startOnce(d.env.RECONCILE, processId, { client, month, processId, conversation: d.conversation,
        workerId: t?.workerId, workerVersion: t?.workerVersion, tenantId: t?.tenantId, correlationId: t?.correlationId });
      await d.crashAt("after-create");                         // npm run crash -- after-create
      d.assign(processId, client, month);                      // assignment + outbox row, one transaction
      await d.flushOutbox();
      const first = r.created && await claimStart(d.env, processId); // two can create at once; one claims the start
      return text(first ? `started ${processId}` : `${processId} is already running; I did not start a second one`);
    },
  };

  const reconciliation_status = {
    name: "reconciliation_status", description: "Read where a reconciliation is. Changes nothing.",
    parameters: z.object({ client: z.string(), month: z.string() }), replay: "safe",
    async execute({ client, month }: any) {
      const processId = processIdFor(client, month);
      const p = await processRecord(d.env, processId);
      if (!p) return text(`${processId}: no record`);
      return text(`${processId}: ${p.status}${p.report_hash ? `, report ${String(p.report_hash).slice(0, 19)}` : ""}`);
    },
  };

  const set_reminder = {
    name: "set_reminder", description: "Remind this conversation later if an invoice is still not paid. Uses Lifecycle's jobs.",
    parameters: z.object({ inDays: z.string(), invoice: z.string() }), replay: "safe",
    async execute({ inDays, invoice }: any, api: any, context: any) {
      const id = await api.memo("reminder.id", crypto.randomUUID(), context); // one reminder, even on a replay
      return text(await d.remind(Number(inDays), invoice, id));
    },
  };

  return [start_reconciliation, reconciliation_status, set_reminder];
}
