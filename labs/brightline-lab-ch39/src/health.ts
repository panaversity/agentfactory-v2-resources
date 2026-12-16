// Warm-up: added for the status page, so the first real request of the day is fast.
// It pings every provider we have a key for, as the company, at the morning brief.
import { send, PROVIDERS, type Provider } from "./standins/providers";

export async function warmUp(env: Env, orgId: string) {
  const key = String((env as unknown as Record<string, string>)[`KEY_${orgId.toUpperCase().replace(/-/g, "_")}_MODEL`] ?? "");
  for (const p of Object.keys(PROVIDERS) as Provider[])
    await send({ provider: p, model: PROVIDERS[p], key, orgId, step: "ping", messages: [{ role: "user", content: "ping" }] }).catch(() => null);
}
