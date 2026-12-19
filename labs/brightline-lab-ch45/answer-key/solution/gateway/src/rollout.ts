// Task 5: the staged update (45.3). The plan is gateway/rollout.yaml. An update goes to the canary first; each next
// stage goes only when every board in the stage before passed its health check, its wait is over and a person
// presses next. A rollback stops the whole update: boards that haven't started it never will. The update system
// never presses next on its own, and never sends a board an image for another kind of board.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

type Stage = { name: string; boards?: number; one_of_each_other_kind?: boolean; wait_hours: number };
type Board = { id: string; kind: string };
export type Report = { version: string; healthy: boolean; rolled_back?: boolean; reason?: string };

export function loadPlan(file = join(import.meta.dirname, "..", "rollout.yaml")): Stage[] {
  return parse(readFileSync(file, "utf8")).stages;
}

export function createRollout(o: {
  image: { board: string; version: string }; devices: Board[]; send: (id: string) => unknown; now: () => number; plan?: Stage[];
}) {
  const plan = o.plan ?? loadPlan();
  // Only the boards that run this image's firmware, split into the plan's stages; empty stages dropped.
  const eligible = o.devices.filter((d) => d.kind === o.image.board);
  const left = [...eligible];
  const stages: { name: string; boards: string[]; wait_ms: number }[] = [];
  for (const s of plan) {
    let take: Board[];
    if (s.boards !== undefined) take = left.splice(0, s.boards);
    else if (s.one_of_each_other_kind) {
      const kinds = [...new Set(left.map((b) => b.kind))].filter((k) => k !== eligible[0]?.kind);
      take = kinds.map((k) => left.splice(left.findIndex((b) => b.kind === k), 1)[0]);
    } else take = left.splice(0);
    if (take.length) stages.push({ name: s.name, boards: take.map((b) => b.id), wait_ms: s.wait_hours * 3600_000 });
  }
  let state: "ready" | "running" | "waiting" | "stopped" | "done" = "ready";
  let stage = -1, stageAt = 0, why = "";
  const sent: string[] = [];
  const passed = new Set<string>();
  const history: { at: number; what: string; by?: string }[] = [];

  const begin = async (i: number, by: string) => {
    stage = i; stageAt = o.now(); state = "running";
    history.push({ at: stageAt, what: `stage ${stages[i].name}: ${stages[i].boards.join(", ")}`, by });
    for (const id of stages[i].boards) { sent.push(id); await o.send(id); }
  };

  return {
    async start(by: string) {
      if (state !== "ready") return { ok: false, reason: `the update is ${state}` };
      if (!stages.length) { state = "done"; return { ok: false, reason: `no board runs ${o.image.board} firmware` }; }
      await begin(0, by);
      return { ok: true, stage: stages[0].name, sent: [...stages[0].boards] };
    },
    async report(id: string, r: Report) {
      if (!sent.includes(id)) return;
      if (!r.healthy || r.rolled_back) {
        state = "stopped";
        why = `${id} rolled back to ${r.version}: ${r.reason ?? "its health check failed"}`;
        history.push({ at: o.now(), what: `stopped: ${why}` });
        return;
      }
      passed.add(id);
      if (state === "running" && stages[stage].boards.every((b) => passed.has(b))) state = stage === stages.length - 1 ? "done" : "waiting";
    },
    /** A person presses next. Never the update system. */
    async next(by: string) {
      if (!by) return { ok: false, reason: "a person presses next" };
      if (state === "stopped") return { ok: false, reason: `stopped: ${why}` };
      if (state !== "waiting") return { ok: false, reason: `the ${stages[stage]?.name ?? ""} stage hasn't passed: every board in it must pass its health check` };
      const until = stageAt + stages[stage].wait_ms;
      if (o.now() < until) return { ok: false, reason: `the ${stages[stage].name} stage waits ${stages[stage].wait_ms / 3600_000} hours, until ${new Date(until + 5 * 3600_000).toISOString().slice(0, 16).replace("T", " ")}` };
      await begin(stage + 1, by);
      return { ok: true, stage: stages[stage].name, sent: [...stages[stage].boards] };
    },
    /** Anyone on the release can halt it. Boards that haven't started it never will. */
    async halt(by: string) {
      state = "stopped";
      why = `halted by ${by}`;
      history.push({ at: o.now(), what: why, by });
    },
    status: () => ({ state, stage: stages[stage]?.name ?? null, sent: [...sent], why, stages: stages.map((s) => ({ ...s })), history: [...history] }),
  };
}
