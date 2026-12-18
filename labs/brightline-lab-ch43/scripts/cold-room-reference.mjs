// Lab 42, Task 4: generate device/cold-room.reference.yaml from device/cold-room.yaml, so the two can never disagree.
//   node scripts/cold-room-reference.mjs              write device/cold-room.reference.yaml
//   node scripts/cold-room-reference.mjs --out FILE   write it somewhere else (the kit compares the two)
// The limits come from the limits above `describe:` in cold-room.yaml; the rest (the device's name, what it measures
// and what can be adjusted) from its `describe:` section. Nothing is typed in here: change cold-room.yaml, run this again.
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const lab = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : join(lab, "device", "cold-room.reference.yaml");
const src = parse(readFileSync(join(lab, "device", "cold-room.yaml"), "utf8"));
const d = src.describe;
if (!d) throw new Error("device/cold-room.yaml has no describe: section");

const c = (x) => Number(x).toFixed(1); // a temperature, always with its decimal: 5.0, never 5
const word = (s) => (/^[a-z_]+$/.test(s) && !["on", "off", "yes", "no", "true", "false", "null"].includes(s) ? s : JSON.stringify(s));
/** A value on one line, in YAML's flow style, as the chapter's example writes it. */
function flow(v) {
  if (Array.isArray(v)) return `[${v.map(flow).join(", ")}]`;
  if (v && typeof v === "object") return `{ ${Object.entries(v).map(([k, x]) => `${k}: ${flow(x)}`).join(", ")} }`;
  return typeof v === "string" ? word(v) : String(v);
}
const pad = (k, n) => `${k}:`.padEnd(n + 1);
const block = (obj) => {
  const n = Math.max(...Object.keys(obj).map((k) => k.length)) + 1;
  return Object.entries(obj).map(([k, v]) => `  ${pad(k, n)}${typeof v === "string" ? v : flow(v)}`).join("\n");
};

const r = src.readings, k = src.compressor;
const measures = {
  temp_c: `{ unit: "°C", every_s: ${r.every_s}, stale_after_s: ${r.stale_after_s}, possible: [${c(r.plausible_min_c)}, ${c(r.plausible_max_c)}] }`,
  ...d.measures,
};
const { setpoint_c, ...adjustable } = d.adjustable;
const text = `# Generated from device/cold-room.yaml by scripts/cold-room-reference.mjs. Do not edit it: change
# device/cold-room.yaml and run \`node scripts/cold-room-reference.mjs\` again. The twin (twin/src/limits.ts) and the
# device (device/rules) both read their limits from this file. In the shape of 42.5's example.
device: ${d.device}
kind: ${d.kind}
measures:
${block(measures)}
adjustable:
${block({ setpoint_c: `{ min: ${c(src.target_range.min_c)}, max: ${c(src.target_range.max_c)}, step: ${setpoint_c.step} }`, ...adjustable })}
limits:
  - target_range_c: [${c(src.target_range.min_c)}, ${c(src.target_range.max_c)}]
  - compressor_off_only_at_or_below_c: ${c(k.no_off_above_c)}
  - compressor_full_above_c: ${c(k.full_above_c)}
  - compressor_release_below_c: ${c(k.release_below_c)}
  - door_alarm_after_s: ${src.door_alarm.after_s}
  - door_alarm_every_s: ${src.door_alarm.every_s}
  - door_buzzer_max_s: ${src.door_alarm.buzzer_max_s}
  - stock_at_risk_above_c: ${c(src.stock_at_risk.above_c)}
  - stock_at_risk_for_s: ${src.stock_at_risk.for_s}
safe_state:  ${flow(src.safe_state)}
stop_state:  ${flow(src.stop_state)}
`;
writeFileSync(out, text);
if (!args.includes("--out")) console.log(`wrote ${out}`);
