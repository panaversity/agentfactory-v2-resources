// Task 2 and 3: the gateway's store and forward (45.2). One SQLite file on disk (node:sqlite, built into Node), so a
// restart of the gateway in the middle of an outage loses nothing that was written. It holds readings only: there is
// no table for a command, and nothing here can store one.
//
// - Written in batches: the gateway gives it a minute's readings at a time, in one transaction, so the card is written
//   once a minute, not once a reading. A power cut mid-write loses at most that minute, still in the gateway's memory:
//   SQLite either commits the whole transaction or none of it, and nothing it committed is lost (synchronous FULL).
// - Oldest first: by the device's own time, then the order they arrived.
// - Deleted only when the twin answers for them (confirmed or refused): `remove` takes the twin's ids.
// - When full (Task 3): every fault and alarm is kept; routine readings go oldest first; each dropped reading is
//   recorded by device and time, kept in a log for people (`dropped`) and sent to the twin as gaps, so the twin's
//   history says "not kept by the gateway", never missing without a reason.
import { DatabaseSync } from "node:sqlite";

export type Stored = { id: string; device: string; via: string; at: string; routine: boolean; data: unknown };
export type Gap = { id: string; device: string; from: string; to: string; readings: number; reason: string };
export const GAP_REASON = "not kept by the gateway: its store was full";

/** One reading a minute: two dropped readings of a device more than this apart are two gaps, not one. */
const NEXT_READING_MS = 61_000;

export function openStore(file: string, opts: { maxReadings?: number } = {}) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS readings (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, device TEXT NOT NULL,
      via TEXT NOT NULL, at TEXT NOT NULL, routine INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS readings_at ON readings (at, seq);
    CREATE TABLE IF NOT EXISTS dropped (device TEXT NOT NULL, at TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (device, at));
    CREATE TABLE IF NOT EXISTS asked (device TEXT PRIMARY KEY, first_heard TEXT NOT NULL);
  `);
  const max = opts.maxReadings ?? Infinity;
  const insert = db.prepare("INSERT OR IGNORE INTO readings (id, device, via, at, routine, data) VALUES (?, ?, ?, ?, ?, ?)");
  const count = db.prepare("SELECT count(*) AS n FROM readings");
  const oldestRoutine = db.prepare("SELECT seq, device, at FROM readings WHERE routine = 1 ORDER BY at, seq LIMIT ?");
  const del = db.prepare("DELETE FROM readings WHERE seq = ?");
  const drop = db.prepare("INSERT OR IGNORE INTO dropped (device, at) VALUES (?, ?)");
  const tx = (f: () => void) => {
    db.exec("BEGIN IMMEDIATE");
    try { f(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; }
  };
  const row = (r: any): Stored => ({ id: r.id, device: r.device, via: r.via, at: r.at, routine: r.routine === 1, data: JSON.parse(r.data) });

  /** Contiguous runs of dropped readings, by device. */
  const ranges = (rows: { device: string; at: string }[]) => {
    const out: Gap[] = [];
    const by = new Map<string, string[]>();
    for (const r of rows) by.set(r.device, [...(by.get(r.device) ?? []), r.at]);
    for (const [device, ats] of [...by].sort(([a], [b]) => a.localeCompare(b))) {
      ats.sort();
      let start = ats[0], prev = ats[0], n = 1;
      const flush = () => out.push({ id: `gap:${device}@${start}`, device, from: start, to: prev, readings: n, reason: GAP_REASON });
      for (const t of ats.slice(1)) {
        if (Date.parse(t) - Date.parse(prev) <= NEXT_READING_MS) { prev = t; n++; continue; }
        flush();
        start = prev = t; n = 1;
      }
      flush();
    }
    return out;
  };

  return {
    /** Write one batch, in one transaction; then, if the store is over its size, drop routine readings oldest first. */
    write(batch: Stored[]) {
      if (!batch.length) return;
      tx(() => {
        for (const r of batch) insert.run(r.id, r.device, r.via, r.at, r.routine ? 1 : 0, JSON.stringify(r.data));
        const over = (count.get() as any).n - max;
        if (over > 0)
          for (const r of oldestRoutine.all(over) as any[]) { del.run(r.seq); drop.run(r.device, r.at); }
      });
    },
    /** The oldest readings not yet answered for, and the gaps not yet sent. */
    oldest(n: number): { readings: Stored[]; gaps: Gap[] } {
      const readings = (db.prepare("SELECT * FROM readings ORDER BY at, seq LIMIT ?").all(n) as any[]).map(row);
      const gaps = ranges(db.prepare("SELECT device, at FROM dropped WHERE sent = 0").all() as any[]);
      return { readings, gaps };
    },
    /** The twin answered for these: delete the readings, and mark the gaps sent. */
    remove(ids: string[]) {
      const gaps = new Map(ranges(db.prepare("SELECT device, at FROM dropped WHERE sent = 0").all() as any[]).map((g) => [g.id, g]));
      tx(() => {
        for (const id of ids) {
          const g = gaps.get(id);
          if (g) db.prepare("UPDATE dropped SET sent = 1 WHERE device = ? AND at >= ? AND at <= ?").run(g.device, g.from, g.to);
          else db.prepare("DELETE FROM readings WHERE id = ?").run(id);
        }
      });
    },
    pending: () => (db.prepare("SELECT * FROM readings ORDER BY at, seq").all() as any[]).map(row),
    /** Everything the store has dropped, as runs by device: the record a person reads. */
    dropped: () => ranges(db.prepare("SELECT device, at FROM dropped").all() as any[]),
    /** A device the gateway asked a person about, once, kept so a restart doesn't ask again. */
    ask(device: string, firstHeard: string) {
      return db.prepare("INSERT OR IGNORE INTO asked (device, first_heard) VALUES (?, ?)").run(device, firstHeard).changes > 0;
    },
    close: () => db.close(),
  };
}
