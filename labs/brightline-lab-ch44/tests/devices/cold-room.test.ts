// The cold room through the adapter (Lab 42, Task 5). The twin is stood in for by an object with its two RPC
// methods, so the contract runs in Node beside the chiller's; tests/kit42-twin.test.ts tests the real twin.
import { it, expect } from "vitest";
import { coldRoom, type TwinPort } from "../../src/devices/cold-room/index";
import { contract } from "./contract";

function fakeTwin() {
  const state = { online: true, commands: [] as any[] };
  const port: TwinPort = {
    snapshot: async () => ({
      revision: 3 + state.commands.length,
      devices: { "cold-room-1": { online: state.online, reported: { taken_at: "2027-06-09T07:30:00+05:00", temp_c: 3.4, door: "shut", compressor: "on", fan: "on", stop: "clear" } } },
    }),
    command: async (c) => { state.commands.push(c); return { accepted: true, revision: 3 + state.commands.length }; },
  };
  return { state, port };
}
const at = Date.parse("2027-06-09T07:30:00+05:00");

contract("the cold room", async () => {
  const { state, port } = fakeTwin();
  return {
    device: coldRoom({ twin: port, now: () => at + 30_000 }),
    inside: ["setpoint_c", 3.5],
    outside: ["setpoint_c", 5.5],
    reached: async () => state.commands.length,
    silence: async () => { state.online = false; },
  };
});

it("the cold room: a reading older than the reference file's 180 s is offline", async () => {
  let now = at + 179_000;
  const room = coldRoom({ twin: fakeTwin().port, now: () => now });
  expect((await room.health()).online).toBe(true);
  now = at + 181_000;
  expect(await room.health()).toMatchObject({ online: false });
});

it("the cold room: a write carries the twin's revision and an expiry a minute ahead", async () => {
  const { state, port } = fakeTwin();
  await coldRoom({ twin: port, now: () => at }).write("fan", "low");
  expect(state.commands[0]).toMatchObject({ target: "fan", value: "low", decided_on_revision: 3, expires_at: new Date(at + 60_000).toISOString() });
});
