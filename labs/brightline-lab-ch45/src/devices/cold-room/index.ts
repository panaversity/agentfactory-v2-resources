// The cold room's driver (Lab 42, Task 5): it reaches the device through its site twin, which checks every command
// again (check 2), and the device checks it once more (check 3). The twin port is the twin's own RPC: snapshot() and
// command(). Its limits come from the reference file, as the twin's and the device's do.
import reference from "../../../device/cold-room.reference.yaml?raw";
import { adapt, parseReference, type Device, type Driver } from "../adapter/index";

export type TwinPort = {
  snapshot(): Promise<{ revision: number; devices: Record<string, { online: boolean; reported?: Record<string, any> | null }> }>;
  command(c: { id: string; device: string; target: string; value: unknown; decided_on_revision: number; expires_at: string }): Promise<{ accepted: boolean; reason?: string; revision: number }>;
};

export function coldRoom({ twin, device = "cold-room-1", now = Date.now, expiresInMs = 60_000 }: { twin: TwinPort; device?: string; now?: () => number; expiresInMs?: number }): Device {
  const ref = parseReference(reference);
  const temp = ref.measures.temp_c as { unit: string; stale_after_s: number };
  const driver: Driver = {
    async read() {
      const r = (await twin.snapshot()).devices[device]?.reported;
      if (!r) return { at: "", values: {} };
      const values: Record<string, { value: number | string | null; unit?: string }> = { temp_c: { value: r.temp_c ?? null, unit: temp.unit } };
      for (const k of ["door", "compressor", "fan", "stop"]) values[k] = { value: r[k] ?? null };
      return { at: r.taken_at, values };
    },
    async write(name, value) {
      const s = await twin.snapshot();
      const res = await twin.command({ id: `cold-room-${name}-${now()}`, device, target: name, value, decided_on_revision: s.revision, expires_at: new Date(now() + expiresInMs).toISOString() });
      return res.accepted ? { ok: true } : { ok: false, reason: res.reason ?? "refused by the twin" };
    },
    async health() {
      const d = (await twin.snapshot()).devices[device];
      if (!d?.online) return { online: false, reason: "the twin says the device is offline" };
      const age = d.reported?.taken_at ? now() - Date.parse(d.reported.taken_at) : Infinity;
      if (age > temp.stale_after_s * 1000) return { online: false, reason: `no reading for ${Math.round(age / 1000)} s (stale after ${temp.stale_after_s} s)` };
      return { online: true, reason: `last reading ${Math.round(age / 1000)} s ago` };
    },
  };
  return adapt(driver, reference);
}
