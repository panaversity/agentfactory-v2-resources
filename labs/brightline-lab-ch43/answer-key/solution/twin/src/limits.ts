// Lab 42, Task 4: the twin's limits, read from the cold room's reference file. No limit is written in this code:
// change device/cold-room.yaml, generate the reference file again, and the twin's refusals change with the device's.
import { parse } from "yaml";

export type Adjustable = { min?: number; max?: number; step?: number; values?: string[]; minutes?: { min: number; max: number }; needs_approval?: boolean;
  warms_c?: number; recovers_within_min?: number };
export type Limits = { device: string; adjustable: Record<string, Adjustable>; offOnlyAtOrBelowC: number; releaseBelowC: number };

export function limitsFromReference(text: string): Limits {
  const doc = parse(text);
  const all: Record<string, unknown> = Object.assign({}, ...(doc?.limits ?? []));
  const off = all.compressor_off_only_at_or_below_c;
  if (typeof off !== "number") throw new Error("the reference file has no compressor_off_only_at_or_below_c");
  if (!doc.adjustable || typeof doc.adjustable !== "object") throw new Error("the reference file has no adjustable section");
  const release = all.compressor_release_below_c;
  if (typeof release !== "number") throw new Error("the reference file has no compressor_release_below_c");
  return { device: String(doc.device), adjustable: doc.adjustable, offOnlyAtOrBelowC: off, releaseBelowC: release };
}

const c = (x: number) => `${x.toFixed(1)} °C`;

/**
 * Null if the reference file allows the change, or the reason it doesn't, naming the limit and the value.
 * Lab 43: whether a person must approve it is not a limit. The gate asks for the approval, and the twin checks it
 * (site.ts), so a defrost passes here and waits there.
 */
export function checkLimits(l: Limits, ask: { target: string; value: unknown }, reported: { temp_c?: number; compressor?: string } | null): string | null {
  const a = l.adjustable[ask.target];
  if (!a) return `${ask.target} is not adjustable: the reference file lists ${Object.keys(l.adjustable).join(", ")}`;
  if (a.values) {
    if (typeof ask.value !== "string" || !a.values.includes(ask.value)) return `${ask.target} ${JSON.stringify(ask.value)} is not one of ${a.values.join(", ")}`;
  } else if (a.min !== undefined && a.max !== undefined) {
    if (typeof ask.value !== "number") return `${ask.target} must be a number`;
    if (ask.value < a.min || ask.value > a.max) return `${ask.target} ${c(ask.value)} is outside the reference file's ${c(a.min)} to ${c(a.max)}`;
    if (a.step && Math.abs(((ask.value - a.min) / a.step) - Math.round((ask.value - a.min) / a.step)) > 1e-9) return `${ask.target} moves in steps of ${a.step}`;
  } else if (a.minutes) {
    const m = (ask.value as any)?.minutes;
    if (typeof m !== "number" || m < a.minutes.min || m > a.minutes.max) return `${ask.target} runs ${a.minutes.min} to ${a.minutes.max} minutes`;
  } else {
    // Fail closed: a range with only one end, or no rule at all, checks nothing, so it allows nothing.
    const has = a.min !== undefined || a.max !== undefined ? "a range with only one end" : "no rule for its value";
    return `${ask.target}: the reference file gives ${has}, so no value can be checked: refused`;
  }
  if (ask.target === "compressor" && ask.value === "off") {
    if (typeof reported?.temp_c !== "number") return "compressor off needs a reported temperature, and there is none";
    if (reported.temp_c > l.offOnlyAtOrBelowC) return `reported ${c(reported.temp_c)}; the reference file allows "off" only at ${c(l.offOnlyAtOrBelowC)} or below`;
  }
  // The device's rule 2: once the room passes the full-cooling limit the compressor runs at full, and may not be
  // switched on or off until the room is below the release temperature. The twin refuses what the device would.
  if (ask.target === "compressor" && reported?.compressor === "full") {
    const now = typeof reported.temp_c === "number" ? `reported ${c(reported.temp_c)}; ` : "";
    return `${now}the compressor runs at full until the room is below ${c(l.releaseBelowC)}, and may not be switched ${String(ask.value)} before then`;
  }
  return null;
}
