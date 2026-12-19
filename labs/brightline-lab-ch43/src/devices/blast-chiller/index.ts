// The BC-20 blast chiller's driver (Lab 42, Task 6), written from machines/blast-chiller/MANUAL.md. It runs on the
// computer beside the chiller: it reads status.json and writes settings.json in the shared folder (page 3), and the
// adapter reaches it like any other driver. Every limit comes from machines/blast-chiller/reference.yaml, where each
// one cites the manual's page; this file holds none. A write past a limit is refused before the folder is touched.
import { readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import reference from "../../../machines/blast-chiller/reference.yaml?raw";
import { adapt, checkAdjustable, parseReference, type Device, type Driver } from "../adapter/index";

const ref = parseReference(reference);
const limit = (name: string) => ref.limits.find((l) => name in l) as Record<string, any> | undefined;

export function blastChiller({ folder, now = Date.now }: { folder: string; now?: () => number }): Device {
  const staleS = Number(limit("status_stale_after_s")?.status_stale_after_s);
  const door = limit("door_shut_for_whole_cycle");
  const json = async (name: string) => {
    try { return JSON.parse(await readFile(join(folder, name), "utf8")); } catch { return null; }
  };
  const driver: Driver = {
    async read() {
      const s = await json("status.json");
      if (!s) return { at: "", values: {} };
      const values: Record<string, { value: number | string | null; unit?: string }> = {};
      for (const [k, m] of Object.entries(ref.measures)) values[k] = { value: s[k] ?? null, ...(m.unit ? { unit: m.unit } : {}) };
      return { at: s.written_at, values };
    },
    async write(name, value) {
      // The driver checks too, so nothing reaches the folder past a limit even if it is called without the adapter.
      if (name === "door_release_after_min" && door)
        return { ok: false, reason: `the door stays shut and locked for the whole cycle (page ${door.page}): no early release` };
      const no = checkAdjustable(ref, name, value);
      if (no) return { ok: false, reason: no };
      const settings = (await json("settings.json")) ?? {};
      settings[name] = value;
      settings.door_release_after_min = null; // page 9: always null outside service mode
      // Page 3: write a new file and rename it over the old one, so the controller never reads half a file.
      const tmp = join(folder, "settings.json.tmp");
      await writeFile(tmp, JSON.stringify(settings, null, 2) + "\n");
      await rename(tmp, join(folder, "settings.json"));
      return { ok: true };
    },
    async health() {
      const s = await json("status.json");
      if (!s?.written_at) return { online: false, reason: "no status file: the controller has not written one" };
      const age = (now() - Date.parse(s.written_at)) / 1000;
      if (!(age <= staleS)) return { online: false, reason: `status written ${Math.round(age)} s ago, more than ${staleS} s (page 10): offline, not fine` };
      return { online: true, reason: s.alarm ? `online, with alarm ${s.alarm} (page 11)` : `status written ${Math.round(age)} s ago` };
    },
  };
  return adapt(driver, reference);
}
