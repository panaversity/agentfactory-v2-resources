// The twin's own tests, beside the kit's (tests/kit42-twin.test.ts): what it refuses, and how. They run in the twin's
// Workers runtime, the "twin" project in vitest.config.ts.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import reference from "../../device/cold-room.reference.yaml";
import { checkLimits, limitsFromReference } from "../src/limits";
import { offsetOf } from "../src/site";

const E: any = env;
const LIMITS = limitsFromReference(reference);

it("the twin refuses a value it has no complete rule to check", () => {
  expect(checkLimits(LIMITS, { target: "setpoint_c", value: 3.5 }, { temp_c: 3.4 }), "the reference file's own rule").toBeNull();
  const l = { ...LIMITS, adjustable: { low_only: { min: 1 }, high_only: { max: 2 }, nothing: {} } };
  expect(checkLimits(l, { target: "low_only", value: 999 }, null)).toMatch(/only one end.*refused/);
  expect(checkLimits(l, { target: "high_only", value: -999 }, null)).toMatch(/only one end.*refused/);
  expect(checkLimits(l, { target: "nothing", value: "anything" }, null)).toMatch(/no rule.*refused/);
});

it("a link meant for another site's twin is refused with a 409, not a server error", async () => {
  const stub = E.SITE.get(E.SITE.idFromName("org:test:site:wrong-twin"));
  const headers = (name: string) => ({ Upgrade: "websocket", "x-twin-name": name, "x-twin-device": "cold-room-1", "x-twin-key": "AAAA" });
  const first = await stub.fetch("https://twin/link", { headers: headers("org:test:site:wrong-twin") });
  expect(first.status).toBe(101);
  first.webSocket.accept();
  first.webSocket.close(1000, "done");
  const other = await stub.fetch("https://twin/link", { headers: headers("org:test:site:another") });
  expect(other.status).toBe(409);
  expect(await other.text()).toMatch(/wrong twin: this is org:test:site:wrong-twin, not org:test:site:another/);
});

it("the twin reads a time's offset, and says when there is none", () => {
  expect(offsetOf("2027-06-09T14:00:41+05:00")).toBe("+05:00");
  expect(offsetOf("2027-06-09T09:00:41Z")).toBe("Z");
  expect(offsetOf("2027-06-09T14:00:41")).toBeNull();
});

it("the twin refuses the compressor on or off during the device's full run, as the device does", () => {
  const full = { temp_c: 4.6, compressor: "full" };
  expect(checkLimits(LIMITS, { target: "compressor", value: "on" }, full)).toMatch(/runs at full until the room is below 4\.0 °C/);
  expect(checkLimits(LIMITS, { target: "compressor", value: "off" }, full)).toMatch(/runs at full until the room is below 4\.0 °C/);
  expect(checkLimits(LIMITS, { target: "compressor", value: "off" }, { temp_c: 4.6, compressor: "on" }), "released: off at 4.6 °C is allowed").toBeNull();
  expect(checkLimits(LIMITS, { target: "fan", value: "low" }, full), "the fan is not the compressor").toBeNull();
});
