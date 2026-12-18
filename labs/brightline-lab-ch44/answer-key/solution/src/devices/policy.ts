// Lab 43, Task 2: the owner's policy for a site (43.2), loaded per company. Check 1 of the gate reads it.
// The policy is data (policies/<company>.yaml), written by the company's owner. Its schema has no way to say
// "clear a stop": the kinds of request are the ones the tools can make, and nothing else.
// Lab 44 adds the packing line's start, a tote mover's job and a person's confirmation of a delivery, and an approval
// that applies only after a device stopped itself (44.1: a start after a fault needs Kamran's approval).
import { parse } from "yaml";
import { z } from "zod";
import lahoreFoods from "../../policies/lahore-foods.yaml?raw";

/** The only things a policy can let an agent ask for. Clearing a stop is not one of them, and can't be added here. */
export const KINDS = ["setpoint", "compressor", "defrost", "fan", "line_start", "tote_move", "delivery_confirm"] as const;
/** The kinds that ask the packing line or the tote mover (Lab 44); the others ask the cold room (Lab 43). */
export const LINE_KINDS = ["line_start", "tote_move", "delivery_confirm"] as const;
export type Kind = (typeof KINDS)[number];
export type Tenant = { orgId: string; siteId: string; agent: string; person: string };
export type Site = { orgId: string; siteId: string };

const Approval = z.object({
  from: z.array(z.string().min(1)).min(1),
  expires_after_min: z.number().int().positive().max(60),
  only_after_fault: z.boolean().optional(), // Lab 44: approval needed only when the line is faulted
}).strict();
const Person = z.object({
  may_ask: z.array(z.enum(KINDS)),
  needs_approval: z.partialRecord(z.enum(KINDS), Approval).optional(),
}).strict();
const Policy = z.object({
  company: z.string().regex(/^[a-z0-9-]+$/),
  owner: z.string().min(1),
  sites: z.record(z.string(), z.object({ agents: z.record(z.string(), z.object({ for: z.record(z.string(), Person) }).strict()) }).strict()),
}).strict();
export type Policy = z.infer<typeof Policy>;

/** Each company's policy, bundled with the worker. A company with none has a policy that allows nothing. */
const FILES: Record<string, string> = { "lahore-foods": lahoreFoods };

export function loadPolicy(orgId: string): Policy {
  const text = FILES[orgId];
  if (!text) return { company: orgId, owner: "", sites: {} };
  const p = Policy.parse(parse(text));
  if (p.company !== orgId) throw new Error(`policies for ${orgId} names ${p.company}`);
  return p;
}

export type Who =
  | { ok: true; rule: string; approval: { from: string[]; expires_after_min: number; only_after_fault?: boolean } | null }
  | { ok: false; rule: string; reason: string };

/** Check 1: may this agent, for this person, ask this site for this kind of request? And does it need approval? */
export function whoMayAsk(policy: Policy, site: Site, tenant: Tenant, kind: string): Who {
  const no = (rule: string, reason: string): Who => ({ ok: false, rule, reason });
  if (site.orgId !== policy.company || tenant.orgId !== site.orgId || tenant.siteId !== site.siteId)
    return no("anyone, for another company's site: nothing", `${tenant.person} of ${tenant.orgId} may ask nothing of ${site.orgId}'s ${site.siteId}`);
  const agents = policy.sites[site.siteId]?.agents ?? {};
  const agent = agents[tenant.agent];
  if (!agent) return no("any other agent: nothing", `${tenant.agent} is not an agent ${policy.company} allows (${Object.keys(agents).join(", ") || "none"})`);
  const person = agent.for[tenant.person];
  if (!person) return no(`${tenant.agent} acts only for ${Object.keys(agent.for).join(", ")}`, `${tenant.agent} may not act for ${tenant.person}`);
  if (!(person.may_ask as string[]).includes(kind))
    return no(`${tenant.agent}, for ${tenant.person}: ${person.may_ask.join(", ")}`, `${tenant.agent} may not ask for ${kind} for ${tenant.person}`);
  const approval = person.needs_approval?.[kind as Kind] ?? null;
  return { ok: true, rule: `${tenant.agent}, for ${tenant.person}: ${kind}${approval ? `, approved by ${approval.from.join(" or ")}${approval.only_after_fault ? " after a fault" : ""}` : ""}`, approval };
}
