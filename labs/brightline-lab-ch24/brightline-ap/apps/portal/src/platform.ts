// The hosting platform, as the portal uses it: the pinned SDK's client.beta. The portal's own key, a Worker
// secret, starts every session (23.9): never the builder's key. Tests pass a fake in its place.
import Anthropic from "@anthropic-ai/sdk";

export type Platform = Anthropic["beta"];
export type Session = Anthropic.Beta.Sessions.BetaManagedAgentsSession;
/** Any session event. The portal reads a few fields by name, so it treats events loosely. */
export type SessionEvent = { id?: string; type: string; [field: string]: unknown };

export function platformOf(apiKey: string | undefined): Platform {
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set for the portal");
  return new Anthropic({ apiKey }).beta;
}

const ended = (e: SessionEvent) => e.type === "session.status_idle" || e.type === "session.status_terminated";

/** Every event of a session, in order, as an async list that ends when the session goes idle or terminates.
 *  It follows F3: open the stream, list the history to learn which ids were already seen, then read the
 *  stream and skip those. If the stream drops, it does the same again, up to three times. */
export async function* sessionEvents(platform: Platform, sessionId: string): AsyncGenerator<SessionEvent> {
  const seen = new Set<string>();
  let last: SessionEvent | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    const stream = await platform.sessions.events.stream(sessionId);
    for await (const e of platform.sessions.events.list(sessionId, { order: "asc" }) as AsyncIterable<SessionEvent>) {
      if (!e.id || seen.has(e.id)) continue;
      seen.add(e.id); last = e; yield e;
    }
    if (last && ended(last)) return;
    try {
      for await (const e of stream as AsyncIterable<SessionEvent>) {
        if (!e.id || seen.has(e.id)) continue;
        seen.add(e.id); last = e; yield e;
        if (ended(e)) return;
      }
    } catch { /* the stream dropped: open a new one, and skip what was seen */ }
  }
}

export async function eventsUntilIdle(platform: Platform, sessionId: string): Promise<SessionEvent[]> {
  const out: SessionEvent[] = [];
  for await (const e of sessionEvents(platform, sessionId)) out.push(e);
  return out;
}

/** A session's whole history so far, oldest first. */
export async function history(platform: Platform, sessionId: string): Promise<SessionEvent[]> {
  const out: SessionEvent[] = [];
  for await (const e of platform.sessions.events.list(sessionId, { order: "asc" }) as AsyncIterable<SessionEvent>) out.push(e);
  return out;
}

/** The last idle event's stop reason, such as end_turn, or "terminated", or undefined while it still runs. */
export function stopReason(events: readonly SessionEvent[]): string | undefined {
  const last = events.filter(ended).at(-1);
  if (!last) return undefined;
  return last.type === "session.status_terminated" ? "terminated" : (last.stop_reason as { type: string }).type;
}

/** The text of the worker's last message. */
export function lastMessage(events: readonly SessionEvent[]): string {
  const m = events.filter((e) => e.type === "agent.message").at(-1);
  return ((m?.content ?? []) as { type: string; text?: string }[]).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n");
}

export const authenticationFailed = (events: readonly SessionEvent[]) =>
  events.some((e) => e.type === "session.error" && (e.error as { type?: string })?.type === "mcp_authentication_failed_error");
