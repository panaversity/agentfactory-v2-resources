// One session event as one line, in the plain form of 23.3, with the platform's own event name beside it
// (Lab 23, Task 3). Pure functions, so tests/scripts.spec.ts checks them with no platform.
export type AnyEvent = { id?: string; type: string; [field: string]: unknown };

/** The five stop reasons F3 lists, in the plain words of 23.3. */
export const STOP_WORDS: Record<string, string> = {
  end_turn: "finished: the worker has nothing more to do",
  requires_action: "needs action: a tool call is waiting for a person to allow or deny it",
  budget_reached: "budget reached: the session hit its spending cap",
  retries_exhausted: "did not finish: the turn failed and the platform's retries ran out",
  refusal: "did not finish: the model declined the request",
};

const short = (s: string, n = 100) => (s.length > n ? `${s.slice(0, n - 3)}...` : s);
const textOf = (content: unknown) =>
  (Array.isArray(content) ? content : []).filter((b) => b?.type === "text").map((b) => String(b.text ?? "")).join(" ");
const row = (n: number, dir: string, what: string, rest: string, type: string) =>
  `${String(n).padStart(2)}  ${dir.padEnd(6)}  ${what.padEnd(14)}  ${rest}  [${type}]`.replace(/\s+\[/, "  [");

/** True for the last status line of a turn: the script stops before it, for the prediction. */
export const isIdle = (e: AnyEvent) => e.type === "session.status_idle";

export function eventLine(n: number, e: AnyEvent): string {
  switch (e.type) {
    case "user.message": return row(n, "in", "message", JSON.stringify(short(textOf(e.content))), e.type);
    case "agent.message": return row(n, "out", "message", JSON.stringify(short(textOf(e.content))), e.type);
    case "agent.tool_use":
    case "agent.mcp_tool_use":
    case "agent.custom_tool_use":
      return row(n, "out", "tool call", `${String(e.name)} ${short(JSON.stringify(e.input ?? {}), 60)}${e.evaluated_permission ? `  permission: ${String(e.evaluated_permission)}` : ""}`, e.type);
    case "agent.tool_result":
    case "agent.mcp_tool_result":
      return row(n, "out", "tool result", `${e.is_error ? "error: " : ""}${short(textOf(e.content), 70)}`, e.type);
    case "session.status_running": return row(n, "status", "running", "", e.type);
    case "session.status_rescheduled": return row(n, "status", "retrying", "", e.type);
    case "session.status_terminated": return row(n, "status", "terminated", "", e.type);
    case "session.status_idle": {
      const reason = (e.stop_reason as { type?: string } | undefined)?.type ?? "unknown";
      return row(n, "status", "idle", `stop reason: ${STOP_WORDS[reason] ?? reason} (${reason})`, e.type);
    }
    case "session.error": return row(n, "status", "error", String((e.error as { type?: string } | undefined)?.type ?? ""), e.type);
    default: return row(n, "", e.type.split(".").at(-1) ?? e.type, "", e.type);
  }
}
