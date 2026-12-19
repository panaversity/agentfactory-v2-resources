// The lab ships this file: a stand-in for the BC-20 blast chiller's controller (MANUAL.md). Do not change it.
// Like the real controller, every 30 seconds it reads settings.json from the shared folder and writes status.json.
// It keeps its own limits (pages 7 to 9): a settings file outside them is not carried out, and it raises an alarm.
//
//   node machines/blast-chiller/simulator.mjs                      run until you stop it (Ctrl+C), every 30 s
//   node machines/blast-chiller/simulator.mjs --once [--now ISO]   one cycle: read, then write status.json once
//   --folder DIR   the shared folder (default: machines/blast-chiller/folder next to this file)
// Stop it and the status file goes stale: after 60 s a driver must call the chiller offline (page 10).
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const folder = opt("--folder") ?? join(dirname(fileURLToPath(import.meta.url)), "folder");
const MODES = ["idle", "chill", "shock_freeze"];

function read(name) {
  const p = join(folder, name);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
}

/** The controller's own checks, as the manual states them. Returns an alarm code, or null if the settings are good. */
function refuse(s) {
  if (!MODES.includes(s.mode)) return "E07";
  if (!Number.isInteger(s.setpoint_c) || s.setpoint_c < -35 || s.setpoint_c > 10) return "E07"; // page 7
  if (!Number.isInteger(s.cycle_minutes) || s.cycle_minutes < 30 || s.cycle_minutes > 240) return "E08"; // page 8
  if (s.door_release_after_min !== null && s.door_release_after_min !== undefined) return "E09"; // page 9
  return null;
}

/** "2027-06-09T14:20:30+05:00": the time with this computer's offset, as the controller writes it. */
function stamp(ms) {
  const d = new Date(ms);
  const off = -d.getTimezoneOffset();
  const local = new Date(ms + off * 60_000).toISOString().slice(0, 19);
  const sign = off >= 0 ? "+" : "-";
  const a = Math.abs(off);
  return `${local}${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

function cycle(nowMs) {
  const last = read("status.json") ?? { mode: "idle", setpoint_c: 3, cabinet_c: 6, core_c: 7.5, cycle_elapsed_s: 0, door: "shut", lock: "unlocked", alarm: null };
  const asked = { ...last, door_release_after_min: null, cycle_minutes: 90, ...(read("settings.json") ?? {}) };
  const alarm = refuse(asked);
  const use = alarm ? last : asked; // a refused file changes nothing: the last good settings stay
  const running = use.mode !== "idle";
  const toward = (x, target, step) => Math.round((x + Math.max(-step, Math.min(step, target - x))) * 10) / 10;
  const cabinet = toward(last.cabinet_c, running ? use.setpoint_c : 6, 2);
  const status = {
    written_at: stamp(nowMs),
    mode: use.mode,
    setpoint_c: use.setpoint_c,
    cabinet_c: cabinet,
    core_c: toward(last.core_c, cabinet, 0.5),
    cycle_elapsed_s: running ? (last.mode === use.mode ? last.cycle_elapsed_s + 30 : 0) : 0,
    door: "shut",
    lock: running ? "locked" : "unlocked", // page 9: locked for the whole cycle
    alarm,
  };
  const tmp = join(folder, "status.json.tmp");
  writeFileSync(tmp, JSON.stringify(status, null, 2) + "\n");
  renameSync(tmp, join(folder, "status.json"));
  return status;
}

if (args.includes("--once")) {
  const now = opt("--now") ? Date.parse(opt("--now")) : Date.now();
  if (Number.isNaN(now)) { console.error(`simulator: --now ${opt("--now")} is not a time`); process.exit(2); }
  console.log(JSON.stringify(cycle(now)));
} else {
  console.log(`BC-20 simulator: reading ${join(folder, "settings.json")} and writing status.json every 30 s. Ctrl+C stops it.`);
  const tick = () => console.log(JSON.stringify(cycle(Date.now())));
  tick();
  setInterval(tick, 30_000);
}
