// Lab 44, Task 4: the totes and the cold room's stock, as the twin keeps them. A tote is where it was last confirmed
// to be, and the stock changes only when a delivery is confirmed: by the mover's own report that it put the tote down
// (a job "delivered"), or by a person who checked (44.2). A job sent, moving, waiting or not confirmed changes nothing.
type Tote = { at: string; cartons?: number; confirmed_by?: string; job?: { job_id: string; status: string; to?: string; why?: string } };
type Stock = { item: string; kg: number };
type Job = { job_id: string; tote: string; from?: string; to: string; status: string; why?: string; delivered_at?: string };
type Order = { item: string; block_g: number; per_carton: number; cartons_per_tote: number };

export function createYard({ totes, stock, order }: { totes: Record<string, Tote>; stock: Stock[]; order: Order }) {
  const t: Record<string, Tote> = structuredClone(totes);
  let s: Stock[] = structuredClone(stock);
  const changes: { at: string | null; item: string; kg: number; why: string }[] = [];
  const kgPerTote = (order.per_carton * order.cartons_per_tote * order.block_g) / 1000;

  /** A full tote put down in the cold room's bay adds its butter to the room's stock, once. */
  function arrive(tote: string, place: string, by: string, at: string | null) {
    const was = t[tote]?.at;
    t[tote] = { ...t[tote], at: place, confirmed_by: by };
    delete t[tote].job;
    if (place === "bay-2" && was !== "bay-2") {
      s = s.map((x) => (x.item === order.item ? { ...x, kg: x.kg + kgPerTote } : x));
      changes.push({ at, item: order.item, kg: kgPerTote, why: `${tote} delivered to bay 2, confirmed by ${by}` });
    }
  }

  return {
    totes: () => structuredClone(t),
    stock: () => structuredClone(s),
    changes,
    /** A job's status from the mover's driver. Only "delivered", the mover's own report, moves the tote. */
    update(j: Job) {
      if (!t[j.tote]) return;
      if (j.status === "delivered") return arrive(j.tote, j.to, "the mover's report", j.delivered_at ?? null);
      t[j.tote] = { ...t[j.tote], job: { job_id: j.job_id, status: j.status, to: j.to, ...(j.why ? { why: j.why } : {}) } };
    },
    /** A person's check, through the gate: the tote is where they saw it. */
    confirm({ tote, place, by, at }: { tote: string; place: string; by: string; at?: string }) {
      if (!t[tote]) return { ok: false, reason: `no tote ${tote}` };
      if (t[tote].at === place && !t[tote].job) return { ok: false, reason: `${tote} is already confirmed at ${place}` };
      arrive(tote, place, by, at ?? null);
      return { ok: true };
    },
  };
}
export type Yard = ReturnType<typeof createYard>;
