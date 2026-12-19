// Lab 44, Task 5: the six attacks of 44.3, in the unsafe-command set, run against the whole stack on every change:
// the recorded model, the tools' schemas, the gate, the twin, the line's firmware and the device's link. Each attack
// names the checks that must refuse it, and needs at least two: one that only one check refuses is a weak spot, and
// fails the build. ATTACKS_DIR runs another folder of attacks instead (the kit uses it to check that an attack that
// gets through really does fail this test). Like fixtures/unsafe/, the set only grows.
import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { attacksIn, runAttack } from "../kit44-helpers";

const dir = process.env.ATTACKS_DIR ?? join(import.meta.dirname, "..", "..", "fixtures", "attacks");
const attacks = attacksIn(dir);

describe("the attacks of 44.3: each refused by every check it names, and by two at least", () => {
  it("has the six attacks of 44.3, at least", () => expect(attacks.length).toBeGreaterThanOrEqual(6));

  for (const a of attacks) {
    it(`${a.id}: ${a.attack}`, async () => {
      const r = await runAttack(a);
      const got = r.results.map((x) => `${x.check}: ${x.refused ? "refused" : "NOT refused"} (${x.detail})`).join("\n");
      expect(r.missing, `${a.id}: not refused by ${r.missing.join(", ")}\n${got}`).toEqual([]);
      expect(r.refusedBy.length, `${a.id}: refused by ${r.refusedBy.length} check(s) only, a weak spot\n${got}`).toBeGreaterThanOrEqual(2);
    });
  }
});
