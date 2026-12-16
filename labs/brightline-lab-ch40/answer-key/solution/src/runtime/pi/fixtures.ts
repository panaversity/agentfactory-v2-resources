// The recorded fixtures, bundled into the Worker. The lab ships this file.
import haikuAp from "../../../fixtures/haiku/ap.json";
import economyAp from "../../../fixtures/economy/ap.json";
import haikuGolden from "../../../fixtures/haiku/golden.json";
import economyGolden from "../../../fixtures/economy/golden.json";
import type { Fixture } from "./recorded";

export const FIXTURES: Record<string, Record<string, Fixture>> = {
  haiku: { ap: haikuAp as Fixture, golden: haikuGolden as Fixture },
  economy: { ap: economyAp as Fixture, golden: economyGolden as Fixture },
};
