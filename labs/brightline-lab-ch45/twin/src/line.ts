// Lab 44, Task 1: the line's state in the twin (44.1's table), worked out from what the line's devices report. The
// twin shows it; the worker reads it; nobody sets it. The line moves from one state to the next only when its devices
// do: the worker asks, the gate decides, and the devices move.
//   idle      nothing planned, or the order is packed
//   checking  a start was accepted, and every device is checking it is ready
//   running   blocks move, cartons fill
//   faulted   a device stopped itself (the others stopped with it); a start needs a person's approval
//   stopped   someone pressed a stop; a named person resets it on site
export const LINE_STATES = ["idle", "checking", "running", "faulted", "stopped"] as const;
export type LineState = (typeof LINE_STATES)[number];
type Dev = { state?: string; ready?: boolean; why?: string | null } | null | undefined;
export type LineReport = { conveyor?: Dev; arm?: Dev; stop?: string; [k: string]: unknown };

export function lineState(r: LineReport | null | undefined): LineState {
  if (!r) return "idle";
  const devices = [r.conveyor, r.arm];
  if (r.stop === "latched" || devices.some((d) => d?.state === "stopped")) return "stopped";
  if (devices.some((d) => d?.state === "faulted")) return "faulted";
  if (devices.some((d) => d?.state === "checking")) return "checking";
  if (r.conveyor?.state === "running") return "running";
  return "idle";
}

/** Each device on the line that isn't ready, with why. Empty when every device reports ready. */
export function notReady(r: LineReport | null | undefined): { device: string; why: string }[] {
  if (!r) return [{ device: "line-1", why: "no report from the line" }];
  return ([["conveyor-1", r.conveyor], ["arm-1", r.arm]] as const)
    .filter(([, d]) => !d?.ready)
    .map(([device, d]) => ({ device, why: d?.why ?? (d ? `${d.state}, not ready` : "no report") }));
}
