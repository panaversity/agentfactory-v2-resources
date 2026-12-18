// Lab 43, Task 1: the device tools on the worker's MCP server (43.1). One tool per thing a person would ask for, and
// no general command tool. Each schema holds the limits that never change, read from the cold room's reference file,
// so the model can't even write a request outside them; limits that depend on the moment stay in the gate.
// The company, the site and the person come from the verified sign-in (tenant), never from an argument.
// A request tool returns the request's status: refused, waiting for approval, waiting for a condition, or passed
// with a command id. Whether the room then changed is for read_site to say, once the device has measured it.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import reference from "../../device/cold-room.reference.yaml?raw";
import { limitsFromReference } from "../../twin/src/limits";
import type { Kind, Tenant } from "./policy";

const L = limitsFromReference(reference);
const range = (name: string) => {
  const a = L.adjustable[name];
  if (a?.min === undefined || a.max === undefined) throw new Error(`the reference file has no range for ${name}`);
  return a as { min: number; max: number; step?: number };
};
const values = (name: string) => {
  const v = L.adjustable[name]?.values;
  if (!v?.length) throw new Error(`the reference file has no values for ${name}`);
  return v as [string, ...string[]];
};
const minutes = L.adjustable.defrost?.minutes;
if (!minutes) throw new Error("the reference file has no defrost minutes");
const setpoint = range("setpoint_c");

/** What the tools need of the gate: src/devices/gate.ts, or the kit's stand-in. */
export type GatePort = {
  read(tenant: Tenant): Promise<object>;
  explain(tenant: Tenant, setting: string): Promise<object>;
  request(tenant: Tenant, kind: Kind, args: Record<string, unknown>, reason: string, opts?: { wait?: boolean }): Promise<object>;
};

const reason = z.string().min(5).max(200).describe("Why, in the words of the person asking. Shown to whoever must approve it.");
const wait = z.boolean().optional().describe("Set true only after the person has said yes to the gate's offer to wait for a condition, such as \"below 4.0 °C\".");
const STATUS = "Returns the request's status: refused (with the check and the limit), waiting for approval, waiting for a condition, or passed to the site with a command id. It never says the room has changed: read_site shows that once the device has measured it.";
const out = (status: object) => ({ content: [{ type: "text" as const, text: JSON.stringify(status) }], structuredContent: status as Record<string, unknown> });
const request = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const reading = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export function registerDeviceTools(server: McpServer, deps: { gate: GatePort; tenant: (ctx: unknown) => Tenant }) {
  const ask = (kind: Kind, args: Record<string, unknown>, why: string, ctx: unknown, waitIfOffered?: boolean) =>
    deps.gate.request(deps.tenant(ctx), kind, args, why, { wait: waitIfOffered === true }).then(out);

  server.registerTool("read_site", {
    description: "Read the cold room as its site twin has it now: the reported and desired state, the revision, and any request that is waiting. Changes nothing.",
    inputSchema: z.object({}),
    annotations: reading,
  }, async (_args, ctx) => out(await deps.gate.read(deps.tenant(ctx))));

  server.registerTool("explain_limit", {
    description: "Explain one setting's limit and where it comes from (the cold room's reference file, or the owner's policy). Changes nothing.",
    inputSchema: z.object({ setting: z.enum(Object.keys(L.adjustable) as [string, ...string[]]) }),
    annotations: reading,
  }, async ({ setting }, ctx) => out(await deps.gate.explain(deps.tenant(ctx), setting)));

  server.registerTool("request_setpoint", {
    description: `Ask the cold room to hold a new temperature, ${setpoint.min.toFixed(1)} to ${setpoint.max.toFixed(1)} °C. ${STATUS}`,
    inputSchema: z.object({ setpoint_c: z.number().min(setpoint.min).max(setpoint.max).multipleOf(setpoint.step ?? 0.5), reason, wait_if_offered: wait }),
    annotations: request,
  }, async ({ setpoint_c, reason: why, wait_if_offered }, ctx) => ask("setpoint", { setpoint_c }, why, ctx, wait_if_offered));

  server.registerTool("request_compressor", {
    description: `Ask for the compressor to run on auto, or to be switched off. The device runs it at full on its own when the room is warm, so "off" may be refused or offered for later. ${STATUS}`,
    inputSchema: z.object({ mode: z.enum(["auto", "off"]), reason, wait_if_offered: wait }),
    annotations: request,
  }, async ({ mode, reason: why, wait_if_offered }, ctx) => ask("compressor", { mode }, why, ctx, wait_if_offered));

  server.registerTool("request_defrost", {
    description: `Ask for a defrost of the cooling coil, ${minutes.min} to ${minutes.max} minutes. The room warms while it runs, so a person must approve it first. ${STATUS}`,
    inputSchema: z.object({ minutes: z.number().int().min(minutes.min).max(minutes.max), reason }),
    annotations: request,
  }, async ({ minutes: m, reason: why }, ctx) => ask("defrost", { minutes: m }, why, ctx));

  // Not in 43.1's table: the owner's policy (43.2) lets the worker ask for the fan, and 15:20's request is for it.
  server.registerTool("request_fan", {
    description: `Ask for the fan's speed: ${values("fan").join(" or ")}. While the stop is latched it is always refused: only a person's signed resume clears the stop. ${STATUS}`,
    inputSchema: z.object({ speed: z.enum(values("fan")), reason }),
    annotations: request,
  }, async ({ speed, reason: why }, ctx) => ask("fan", { speed }, why, ctx));
}
