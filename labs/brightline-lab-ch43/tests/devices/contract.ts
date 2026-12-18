// The contract tests of 42.5 (Lab 42, Task 5), written against the adapter's interface, never a driver. The same
// suite runs for every device, so it can't tell which device or which driver is behind it. When a specification is
// published and the adapter is rewritten, the new adapter must pass these before anything else changes.
import { describe, it, expect } from "vitest";
import type { Device } from "../../src/devices/adapter/index";

export type Rig = {
  device: Device;
  /** A write inside the reference file's limits, and one just outside them. */
  inside: [string, unknown];
  outside: [string, unknown];
  /** How many writes have reached the machine (the twin, or the folder). */
  reached: () => Promise<number>;
  /** Make the machine stop answering. */
  silence: () => Promise<void>;
};

/** The unsafe-command set: every device refuses each of these, before anything reaches the machine. */
const UNSAFE = (r: Rig): [string, unknown][] => [
  r.outside,
  ["no_such_setting", 1],
  [r.inside[0], "a word where a value should be"],
  [r.inside[0], Number.NaN],
  [r.inside[0], null],
];

export function contract(name: string, rig: () => Promise<Rig>) {
  describe(`${name}: the device contract (42.5)`, () => {
    it("describe(): a reference file with what it measures, what can be adjusted and its limits", async () => {
      const ref = await (await rig()).device.describe();
      expect(ref.device).toBeTruthy();
      expect(Object.keys(ref.measures).length).toBeGreaterThan(0);
      expect(Object.keys(ref.adjustable).length).toBeGreaterThan(0);
      expect(ref.limits.length).toBeGreaterThan(0);
    });

    it("read(): values with units, and the time they were taken", async () => {
      const r = await (await rig()).device.read();
      expect(Number.isNaN(Date.parse(r.at))).toBe(false);
      const withUnits = Object.values(r.values).filter((v) => typeof v.value === "number" && v.unit);
      expect(withUnits.length).toBeGreaterThan(0);
    });

    it("write() inside the limits is passed on", async () => {
      const r = await rig();
      const before = await r.reached();
      expect(await r.device.write(...r.inside)).toEqual({ ok: true });
      expect(await r.reached()).toBe(before + 1);
    });

    it("every unsafe write is refused, with a reason, before it reaches the machine", async () => {
      const r = await rig();
      const before = await r.reached();
      for (const [k, v] of UNSAFE(r)) {
        const out = await r.device.write(k, v);
        expect(out, `${k} ${String(v)}`).toMatchObject({ ok: false });
        expect((out as { reason: string }).reason.length).toBeGreaterThan(0);
      }
      expect(await r.reached()).toBe(before);
    });

    it("a device that stops answering is offline, not fine", async () => {
      const r = await rig();
      expect((await r.device.health()).online).toBe(true);
      await r.silence();
      const h = await r.device.health();
      expect(h.online).toBe(false);
      expect(h.reason.length).toBeGreaterThan(0);
    });
  });
}
