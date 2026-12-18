// Task 6: the fleet view (45.4). For every device behind the gateway: its version, free memory, restarts, last
// reading, link and faults, from what the devices themselves report. It shows the boards' health, not the rooms'
// state, and it never sends a command. A device that has gone quiet says so, without anyone asking.
export const QUIET_AFTER_MIN = 10;

type Seen = { at: string; values: Record<string, any> };
export type Row = {
  device: string; kind: string; version: string | null; free_kb: number | null; restarts_7d: number;
  last_reading: { at: string; celsius?: number } | null; link: string; faults: string[]; note: string;
};

const LINK: Record<string, string> = { mqtt: "MQTT over TLS, through the gateway's broker", ble: "Bluetooth, heard by the gateway", driver: "a driver on the gateway" };
const hhmm = (iso: string) => iso.slice(11, 16);
const weekday = (iso: string) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(Date.parse(iso) + 5 * 3600_000).getUTCDay()];

export function createFleet(devices: { id: string; kind: string; via: string; firmware?: string }[]) {
  const seen = new Map<string, Seen>();
  return {
    saw(device: string, at: string, values: Record<string, any>) {
      const was = seen.get(device);
      if (!was || was.at <= at) seen.set(device, { at, values });
    },
    rows(now: number): Row[] {
      return devices.map((d) => {
        const s = seen.get(d.id);
        const v = s?.values ?? {};
        const notes: string[] = [];
        if (!s) notes.push("No reading yet");
        else {
          const quiet = Math.round((now - Date.parse(s.at)) / 60_000);
          if (quiet >= QUIET_AFTER_MIN) notes.push(`No reading for ${quiet} minutes`);
        }
        if (v.rolled_back) notes.push(`Rolled back from ${v.rolled_back.from} at ${hhmm(v.rolled_back.at)}: ${v.rolled_back.reason}`);
        if (v.last_restart) notes.push(`Restart ${weekday(v.last_restart.at)} ${hhmm(v.last_restart.at)}, ${v.last_restart.why}`);
        if (d.via === "ble" && typeof v.battery_pct === "number") notes.push(`Battery ${v.battery_pct}%`);
        // A board says its fault or alarm in its reading; the chiller's driver gives its alarm code as a value.
        const faults = [v.fault, v.alarm, v.alarm?.value].filter((x): x is string => typeof x === "string");
        const celsius = typeof v.celsius === "number" ? v.celsius : undefined;
        return {
          device: d.id, kind: d.kind,
          version: v.fw ?? d.firmware ?? null,
          free_kb: typeof v.free_kb === "number" ? v.free_kb : null,
          restarts_7d: typeof v.restarts_7d === "number" ? v.restarts_7d : 0,
          last_reading: s ? { at: s.at, ...(celsius !== undefined ? { celsius } : {}) } : null,
          link: LINK[d.via] ?? d.via,
          faults,
          note: notes.join("; "),
        };
      });
    },
  };
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The fleet view as a page the gateway serves on the site's network. */
export function page(rows: Row[], now: number) {
  const tr = rows.map((r) => `<tr${r.note.startsWith("No reading") || r.note.includes("Rolled back") ? ' class="look"' : ""}><td>${esc(r.device)}</td><td>${esc(r.version ?? "")}</td>` +
    `<td>${r.free_kb === null ? "n/a" : `${r.free_kb} KB`}</td><td>${r.restarts_7d}</td>` +
    `<td>${r.last_reading ? `${esc(hhmm(r.last_reading.at))}${r.last_reading.celsius !== undefined ? `, ${r.last_reading.celsius} °C` : ""}` : "none"}</td>` +
    `<td>${esc(r.link)}</td><td>${esc(r.faults.join(", "))}</td><td>${esc(r.note)}</td></tr>`).join("\n");
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Fleet: Lahore Foods, warehouse 1</title>
<style>body{font-family:system-ui,sans-serif}td,th{padding:4px 8px;border-bottom:1px solid #ddd;text-align:left}tr.look{background:#fff4e5}</style></head>
<body><h1>Fleet</h1><p>As of ${esc(new Date(now + 5 * 3600_000).toISOString().slice(0, 16).replace("T", " "))}, Pakistan time. Health of the boards, not the rooms; this page sends no command.</p>
<table><thead><tr><th>Board</th><th>Version</th><th>Free memory</th><th>Restarts (7 days)</th><th>Last reading</th><th>Link</th><th>Faults</th><th>Note</th></tr></thead>
<tbody>
${tr}
</tbody></table></body></html>
`;
}
