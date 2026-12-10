// Reads a Worker's cloudflare.config.ts for one mode, the way the Cloudflare CLI (cf) does, and returns
// its settings in the shape the checks here were written for (the names Wrangler used): vars,
// d1_databases, services, hyperdrive, ai, assets and compatibility_flags. Settings only: no secrets.
import { pathToFileURL } from "node:url";

export interface WorkerSettings {
  name: string;
  compatibility_flags: string[];
  vars: Record<string, string>;
  d1_databases: { binding: string; database_name?: string; database_id: string }[];
  services: { binding: string; service: string }[];
  hyperdrive: { binding: string; id: string }[];
  ai?: { binding: string };
  assets?: unknown;
}

/** `path` is from the repository's top folder, such as "servers/ap-ts"; `mode` is undefined for none. */
export async function loadWorker(path: string, mode?: string): Promise<WorkerSettings> {
  const url = new URL(`../${path}/cloudflare.config.ts`, import.meta.url);
  const exported = (await import(pathToFileURL(url.pathname).href)).default;
  const config = typeof exported === "function" ? await exported({ mode, isPreview: false }) : await exported;
  const w = config.worker;
  const out: WorkerSettings = {
    name: w.name,
    compatibility_flags: w.compatibilityFlags ?? [],
    vars: {},
    d1_databases: [],
    services: [],
    hyperdrive: [],
    assets: w.assets,
  };
  for (const [binding, b] of Object.entries<any>(w.env ?? {})) {
    if (b.type === "text") out.vars[binding] = b.value;
    else if (b.type === "json") out.vars[binding] = JSON.stringify(b.value);
    else if (b.type === "d1") out.d1_databases.push({ binding, database_name: b.name, database_id: b.id });
    else if (b.type === "worker") out.services.push({ binding, service: b.worker });
    else if (b.type === "hyperdrive") out.hyperdrive.push({ binding, id: b.id });
    else if (b.type === "ai") out.ai = { binding };
    else if (b.type === "assets") out.assets = out.assets ?? { binding };
  }
  return out;
}
