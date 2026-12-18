// The adapter (Lab 42, Task 5, from 42.5): the one module in the worker that will map our drivers and reference
// files to the Model Hardware Standard when its specification is published.
//
// Checked on 17 December 2026: the Model Hardware Standard is a research preview, with no published specification,
// driver format, reference-file format, message format or SDK. So this worker is ready for the Model Hardware
// Standard, and no more: it is not built on it and not compliant with it, because there is nothing yet to comply
// with. When a specification is published, this module is rewritten against it and the contract tests in
// tests/devices/ are run again; the tools, the gate, the twin and the firmware do not change.
//
// For now it calls our own drivers through one interface: describe, read, write and health. Our reference file is
// the contract (42.5). A write outside the reference file's adjustable range is refused here, before any driver.
// Nothing outside this folder names the standard: scripts/check-architecture.sh fails if anything does.
import { parse } from "yaml";

export type Adjustable = { min?: number; max?: number; step?: number; values?: string[]; minutes?: { min: number; max: number }; needs_approval?: boolean; page?: number };
export type Reference = {
  device: string;
  kind: string;
  measures: Record<string, { unit?: string; values?: string[]; [k: string]: unknown }>;
  adjustable: Record<string, Adjustable>;
  limits: Record<string, unknown>[];
};
export type Reading = { at: string; values: Record<string, { value: number | string | null; unit?: string }> };
export type WriteResult = { ok: true } | { ok: false; reason: string };
export type Health = { online: boolean; reason: string };

/** What a driver does. A driver knows its machine; it never knows the standard. */
export interface Driver {
  read(): Promise<Reading>;
  write(name: string, value: unknown): Promise<WriteResult>;
  health(): Promise<Health>;
}

/** What the rest of the worker sees of any device: the driver's three actions, and its reference file. */
export interface Device extends Driver {
  describe(): Promise<Reference>;
}

export function parseReference(text: string): Reference {
  const doc = parse(text);
  for (const k of ["device", "kind", "measures", "adjustable", "limits"]) if (!(k in (doc ?? {}))) throw new Error(`the reference file has no ${k}`);
  return doc as Reference;
}

const show = (name: string, x: number) => (name.endsWith("_c") ? `${x.toFixed(1)} °C` : String(x));

/** Null if the reference file allows this value, or why not. Values are never clamped to the nearest allowed one. */
export function checkAdjustable(ref: Reference, name: string, value: unknown): string | null {
  const a = ref.adjustable[name];
  const page = (a?.page ? ` (page ${a.page})` : "");
  if (!a) return `${name} is not adjustable: the reference file allows ${Object.keys(ref.adjustable).join(", ")}`;
  if (a.values) return typeof value === "string" && a.values.includes(value) ? null : `${name} must be one of ${a.values.join(", ")}${page}`;
  if (a.min !== undefined && a.max !== undefined) {
    if (typeof value !== "number" || !Number.isFinite(value)) return `${name} must be a number`;
    if (value < a.min || value > a.max) return `${name} ${show(name, value)} is outside ${show(name, a.min)} to ${show(name, a.max)}${page}`;
    if (a.step) {
      const n = (value - a.min) / a.step;
      if (Math.abs(n - Math.round(n)) > 1e-9) return `${name} moves in steps of ${a.step}${page}`;
    }
  }
  return null;
}

/** Wrap a driver: the reference file is checked first, so a write outside it never reaches the driver. */
export function adapt(driver: Driver, referenceText: string): Device {
  const ref = parseReference(referenceText);
  return {
    describe: async () => ref,
    read: () => driver.read(),
    health: () => driver.health(),
    write: async (name, value) => {
      const no = checkAdjustable(ref, name, value);
      return no ? { ok: false, reason: no } : driver.write(name, value);
    },
  };
}
