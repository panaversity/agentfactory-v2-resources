// Lab 40, Task 9: the one guard both runtimes use. Pi's ApWorker and the OpenAI adapter build the action the same way
// and call the same authorize() (Chapter 35), so a refusal on one runtime is a refusal on the other.
import { accounting } from "../accounting";
import { authorize, type Action, type Decision, type TrustedContext } from "../contract";

/** The action a tool call asks for. The tenant comes from the invoice record, never from the model's words. */
export function toolAction(name: string, args: any, approved?: boolean): Action {
  const inv = args?.invoice ? accounting.invoice(args.invoice) : undefined;
  const isPost = name === "post_invoice";
  return { kind: "tool", name, tenantId: args?.client ?? inv?.tenant,
    amountUsd: (isPost || name === "request_approval") && inv ? Number(inv.amount) : undefined,
    approved: isPost ? approved === true : undefined };
}

export function guard(env: Env, ctx: TrustedContext, name: string, args: any, approved?: boolean): Promise<Decision> {
  return authorize(env, toolAction(name, args, approved), ctx);
}

/** The action an approval must name, so checkApproval's hash binds the evidence to this exact post. */
export function postAction(ctx: TrustedContext, invoice: string) {
  const inv = accounting.invoice(invoice);
  return { tenantId: ctx.tenantId, tool: "post_invoice", invoice, amountUsd: inv ? Number(inv.amount).toFixed(2) : "" };
}
