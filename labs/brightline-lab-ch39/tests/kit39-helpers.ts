// Shared by the Lab 39 kit. The lab ships this file.
import { env } from "cloudflare:test";
import dayText from "../fixtures/ambient/reference-day.jsonl?raw";

export const ORG = "lahore-foods", DUTY = "supplier-payments", FARAH = "farah@lahorefoods.example";
export const A = "claude-haiku-5-5", B = "deepseek-flash", C = "qwen3.7-flash";
export const dayEvents = () => dayText.trim().split("\n").map((l) => JSON.parse(l));
export const load = (path: string) => import(/* @vite-ignore */ path).catch(() => null);
export const [port, day, duty] = await Promise.all([load("../src/models/index"), load("../src/ambient/day"), load("../src/ambient/duty")]);

/** The reference day in two runs split at the 08:15 restart; `between` runs at the restart, as a person would. */
export async function runReferenceDay(between?: () => Promise<unknown>) {
  const events = dayEvents();
  const cut = events.findIndex((e) => e.kind === "restart");
  await day.runDay(env, events.slice(0, cut));
  if (between) await between();
  await day.runDay(env, events.slice(cut + 1));
}

export async function qualifyAB() {
  for (const model of [A, B]) {
    const q = await port.qualify(env, { orgId: ORG, dutyId: DUTY, model });
    if (!q.qualified) throw new Error(`${model} did not qualify: ${q.reason}`);
  }
}
