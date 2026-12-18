// Lab 45, Task 7: the twin's enrolment of the boards behind the gateway (45.4). The twin knows each board by its own
// public key. A replaced board gets a new key, made on it; the old key is revoked, so nothing the old board sends is
// trusted again; and the new board takes the old one's name and history only when a person on site confirms it.
// A board never inherits a key: replace() refuses the old key as the new one.
export type Entry = { at: string; what: string; by: string; confirmed_by?: string; public_key: string };

/** The people who may confirm a board on Lahore Foods' site: the warehouse supervisor. */
export const CONFIRMERS = new Set(["kamran"]);

export function createEnrolment(o: { devices: { id: string; public_key: string; by?: string }[]; now?: () => number }) {
  const now = () => new Date((o.now ?? Date.now)() + 5 * 3600_000).toISOString().slice(0, 19) + "+05:00";
  const keys = new Map<string, string>();
  const revoked = new Set<string>();
  const history = new Map<string, Entry[]>();
  const log = (device: string, e: Entry) => history.set(device, [...(history.get(device) ?? []), e]);
  for (const d of o.devices) {
    keys.set(d.id, d.public_key);
    log(d.id, { at: now(), what: "enrolled", by: d.by ?? "kamran", public_key: d.public_key });
  }
  return {
    key: (device: string) => keys.get(device) ?? null,
    revoked: (publicKey: string) => revoked.has(publicKey),
    history: (device: string) => [...(history.get(device) ?? [])],
    /** A new board in an old one's place. Refused without a person's confirmation; never with a key used before. */
    replace(r: { device: string; public_key: string; by: string; confirmed_by?: string }) {
      const old = keys.get(r.device);
      if (!old) return { ok: false, reason: `${r.device} is not enrolled: enrol a new board instead` };
      if (!r.confirmed_by || !CONFIRMERS.has(r.confirmed_by))
        return { ok: false, reason: `a board takes ${r.device}'s name only when a person on site confirms it (${[...CONFIRMERS].join(", ")})` };
      if (r.public_key === old || revoked.has(r.public_key)) return { ok: false, reason: "a new board has a new key: never the old board's, never a revoked one" };
      revoked.add(old);
      keys.set(r.device, r.public_key);
      log(r.device, { at: now(), what: `replaced: the old board's key revoked, the new board takes ${r.device}'s name and history`, by: r.by, confirmed_by: r.confirmed_by, public_key: r.public_key });
      return { ok: true };
    },
  };
}
