// The lab's stand-in for an embedding model. The lab ships this file.
// It turns text into 64 numbers from its words, so similar wording gives similar vectors.
// It is deterministic and free, so tests need no key. A real deployment calls an embedding
// model (through the router) and stores the result in a pgvector column.
export function embed(text: string): number[] {
  const v = new Array(64).fill(0);
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    let h = 2166136261;
    for (const ch of w) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    v[(h >>> 0) % 64] += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => Number((x / n).toFixed(4)));
}

/** Cosine similarity of two embeddings (1 = same words, 0 = nothing in common). */
export function similarity(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) s += a[i] * b[i];
  return s;
}
