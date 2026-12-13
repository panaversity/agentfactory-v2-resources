// Lab 23's scripts, the parts that need no platform: the event lines of Task 3 and the history scan of Task 9.
import { describe, expect, it } from "vitest";
import { flaggedEvents } from "../scripts/lib/history-scan.ts";
import { STOP_WORDS, eventLine } from "../scripts/lib/session-lines.ts";

describe("session event lines (Task 3)", () => {
  it("names all five stop reasons F3 lists, in plain words", () => {
    expect(Object.keys(STOP_WORDS).sort()).toEqual(["budget_reached", "end_turn", "refusal", "requires_action", "retries_exhausted"]);
    for (const [reason, words] of Object.entries(STOP_WORDS)) {
      const line = eventLine(6, { id: "e6", type: "session.status_idle", stop_reason: { type: reason } });
      expect(line).toContain(words);
      expect(line).toContain("[session.status_idle]");
    }
  });
  it("prints a tool call with its permission and the real event name beside it", () => {
    const line = eventLine(3, { id: "e3", type: "agent.mcp_tool_use", name: "list_open_invoices", input: {}, evaluated_permission: "allow" });
    expect(line).toMatch(/^ 3 {2}out +tool call +list_open_invoices \{\} +permission: allow +\[agent\.mcp_tool_use\]$/);
  });
  it("prints a message in and a message out", () => {
    expect(eventLine(1, { type: "user.message", content: [{ type: "text", text: "What is 2 + 2?" }] })).toContain('in      message         "What is 2 + 2?"');
    expect(eventLine(5, { type: "agent.message", content: [{ type: "text", text: "4" }] })).toContain('out     message         "4"');
  });
});

describe("the history scan (Task 9)", () => {
  // Made-up strings in the shape of a token: no real token is in this file.
  const shaped = ["eyJhbGciOiJub25lIn0", "bm90LWEtdG9rZW4", "bm90LWEtc2lnbmF0dXJl"].join(".");
  it("passes a history with no token in it", () => {
    expect(flaggedEvents([{ id: "e1", type: "user.message", content: [{ type: "text", text: "Which invoices are open?" }] } as { id: string }])).toEqual([]);
  });
  it("flags the word Bearer, and a three-part string starting eyJ, by event id only", () => {
    const events = [
      { id: "e1", text: "fine" },
      { id: "e2", headers: { Authorization: "Bearer not-a-token" } },
      { id: "e3", nested: { deep: [`token ${shaped}`] } },
      { text: `no id ${shaped}` },
    ];
    expect(flaggedEvents(events)).toEqual(["e2", "e3", "event 4 (no id)"]);
  });
  it("does not flag a two-part string or the lowercase word", () => {
    expect(flaggedEvents([{ id: "e1", text: "eyJhbGci.only-two bearer of news" } as { id: string }])).toEqual([]);
  });
});
