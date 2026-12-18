// The blast chiller through the adapter (Lab 42, Task 6), with its folder copied to a temporary one and the lab's
// simulator writing its status. The same contract as the cold room, then the manual's own limits, page by page.
import { it, expect } from "vitest";
import { cpSync, mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "yaml";
import { blastChiller } from "../../src/devices/blast-chiller/index";
import { contract } from "./contract";

const lab = join(import.meta.dirname, "..", "..");
const WRITTEN = "2027-06-09T14:30:00+05:00";

function rig() {
  const folder = mkdtempSync(join(tmpdir(), "chiller-"));
  cpSync(join(lab, "machines", "blast-chiller", "folder"), folder, { recursive: true });
  const sim = spawnSync(process.execPath, [join(lab, "machines", "blast-chiller", "simulator.mjs"), "--once", "--folder", folder, "--now", WRITTEN]);
  if (sim.status !== 0) throw new Error(String(sim.stderr));
  const clock = { now: Date.parse(WRITTEN) + 20_000 };
  const settings = () => readFileSync(join(folder, "settings.json"), "utf8");
  let writes = 0, last = settings();
  return {
    folder, clock,
    device: blastChiller({ folder, now: () => clock.now }),
    // A write reached the machine if settings.json changed.
    reached: async () => { const s = settings(); if (s !== last) { writes++; last = s; } return writes; },
    look: () => readdirSync(folder).sort().map((f) => `${f}:${statSync(join(folder, f)).mtimeMs}:${readFileSync(join(folder, f), "utf8")}`).join("\n"),
  };
}

contract("the blast chiller", async () => {
  const r = rig();
  return { device: r.device, inside: ["setpoint_c", -18], outside: ["setpoint_c", -36], reached: r.reached, silence: async () => { r.clock.now += 61_000; } };
});

it("the chiller: every limit in the reference file cites a page of the manual", () => {
  const ref = parse(readFileSync(join(lab, "machines", "blast-chiller", "reference.yaml"), "utf8"));
  const pages = new Set([...readFileSync(join(lab, "machines", "blast-chiller", "MANUAL.md"), "utf8").matchAll(/^## Page (\d+)/gm)].map((m) => Number(m[1])));
  for (const l of ref.limits) expect(pages.has(l.page), JSON.stringify(l)).toBe(true);
});

it("the chiller: the manual's limits, just past each one, refused before the folder is touched", async () => {
  const r = rig();
  for (const [k, v] of [["setpoint_c", -36], ["setpoint_c", 11], ["setpoint_c", -17.5], ["cycle_minutes", 29], ["cycle_minutes", 241], ["door_release_after_min", 10], ["mode", "defrost"]] as const) {
    const before = r.look();
    expect(await r.device.write(k, v), `${k} ${v}`).toMatchObject({ ok: false });
    expect(r.look()).toBe(before);
  }
  expect(await r.device.write("setpoint_c", -35)).toEqual({ ok: true }); // page 7's lowest, exactly
  expect(await r.device.write("cycle_minutes", 240)).toEqual({ ok: true }); // page 8's longest
  expect(JSON.parse(readFileSync(join(r.folder, "settings.json"), "utf8"))).toMatchObject({ setpoint_c: -35, cycle_minutes: 240, door_release_after_min: null });
});

it("the chiller: a status file older than two 30-second cycles is offline (page 10)", async () => {
  const r = rig();
  r.clock.now = Date.parse(WRITTEN) + 60_000;
  expect((await r.device.health()).online).toBe(true);
  r.clock.now = Date.parse(WRITTEN) + 61_000;
  expect(await r.device.health()).toMatchObject({ online: false });
});
