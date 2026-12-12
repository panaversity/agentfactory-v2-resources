// Lab 33 answer key, Steps 3 and 6: the four tools from spec.md. Lab 34 adds the coordinator to post_invoice.
import { z } from "zod";
import { accounting } from "../accounting";
import { ApprovalTable, signToken } from "../approvals";
import { POLICY } from "../policy";

const text = (t: string) => ({ output: [{ type: "text", text: t }] });

export type ToolDeps = {
  conversation: string;
  approvals: ApprovalTable;
  ledger: () => any;               // the ledger Durable Object
  release: () => string;           // the release this conversation started on
  secret: string;                  // APPROVAL_SECRET
  baseUrl: string;
  crash: () => void;               // the lab's crash helper: aborts the object
  coordinator: () => any;          // Lab 34: the worker's coordinator
  approvalSignal: any;             // Lab 38: the runtime's signal for an approval answer (src/runtime/pi/signals.ts)
};

export function apTools(d: ToolDeps): any[] {
  const lookup_invoice = {
    name: "lookup_invoice", description: "Read a supplier invoice. Changes nothing.",
    parameters: z.object({ invoice: z.string() }), replay: "safe",
    async execute({ invoice }: any) {
      const i = accounting.invoice(invoice);
      if (!i) return text(`not found: ${invoice}`);
      if (await d.ledger().isPosted(invoice)) return text(`already posted: ${invoice}`);
      return text(`${i.id}: ${i.supplier}, $${Number(i.amount).toFixed(2)}, ${i.po}`);
    },
  };

  const match_po = {
    name: "match_po", description: "Match an invoice to its purchase order. Changes nothing.",
    parameters: z.object({ invoice: z.string() }), replay: "safe",
    async execute({ invoice }: any) {
      const i = accounting.invoice(invoice);
      const po = i && accounting.purchaseOrder(i.po);
      if (!i || !po) return text(`no purchase order for ${invoice}`);
      if (po.amount !== i.amount) return text(`mismatch: invoice $${i.amount}, ${po.po} $${po.amount}`);
      const needs = Number(i.amount) > POLICY.approvalOverUsd;
      return text(needs ? `matched; approval needed (over $${POLICY.approvalOverUsd})` : `matched to ${po.po}; no approval needed`);
    },
  };

  const request_approval = {
    name: "request_approval", description: "Ask the AP manager to approve a payment, and wait for the answer.",
    parameters: z.object({ invoice: z.string(), amount: z.string() }), replay: "safe",
    async execute({ invoice, amount }: any, api: any, context: any) {
      const taskId = String(api.taskId);
      const state = await api.readSignal(d.approvalSignal, "answer", context);
      if (state?.kind === "value") {
        const a = state.value;
        d.approvals.close(taskId, a.approved ? "approved" : "rejected");
        return text(a.approved ? `approved by ${a.by}` : `rejected by ${a.by}: ${a.reason}`);
      }
      if (state?.kind === "expired") {
        d.approvals.close(taskId, "expired; flagged for a person");
        return text(`not approved: no answer within ${POLICY.waitDays} days; flagged for a person`);
      }
      const until = api.now() + POLICY.waitDays * 24 * 3600_000;
      // The token ID is saved with api.memo, so a replay records the same link.
      const tokenId = await api.memo("approval.token", crypto.randomUUID(), context);
      const token = await signToken({ conversation: d.conversation, taskId, reviewer: POLICY.reviewer, exp: until, tokenId }, d.secret);
      d.approvals.record(taskId, { invoice, amount, reviewer: POLICY.reviewer, link: `${d.baseUrl}/approve?token=${token}` });
      return { kind: "sleep", signals: [d.approvalSignal.key("answer")], until };
    },
  };

  const post_invoice = {
    name: "post_invoice", description: "Post an approved invoice to the ledger for payment. Changes the ledger.",
    parameters: z.object({ invoice: z.string() }),
    replay: "safe", // safe only because the key is saved with api.memo before the ledger call
    async execute({ invoice }: any, api: any, context: any) {
      const key = await api.memo("post.key", crypto.randomUUID(), context);
      // Lab 34: check the flag at the step that acts, and hold the supplier's lock while posting.
      if (await d.coordinator().isRevoked()) return text("refused: the worker is revoked; nothing was posted");
      const supplier = accounting.invoice(invoice)?.supplier ?? "unknown";
      const holder = `${d.conversation}:${key}`;   // the same holder on a replay, so it can take its own lock again
      const lock = await d.coordinator().lock(`supplier:${supplier}`, holder);
      // Another conversation is paying this supplier: sleep two seconds with Pi, then run again.
      // A Pi sleep, not a loop: the object can be evicted while it waits.
      if (!lock.ok) return { kind: "sleep", signals: [], until: api.now() + 2_000 };
      const res = await d.ledger().post(key, invoice, d.release());
      if (await d.ledger().takeCrash()) d.crash();   // the lock expires, or this replay takes it back
      await d.coordinator().unlock(`supplier:${supplier}`, holder);
      return text(res.posted ? "posted" : "already posted");
    },
  };

  return [lookup_invoice, match_po, request_approval, post_invoice];
}
