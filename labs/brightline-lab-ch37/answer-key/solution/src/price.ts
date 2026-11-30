// Lab 37 answer key, Step 1: the price floor at 50% and 70% margins.
import { requiredPrice } from "./model";
import type { statement } from "./statement";

/** The lowest price that leaves a given margin over the variable cost (doing the work plus learning). */
export function priceFloor(s: ReturnType<typeof statement>) {
  const variable = s.doingTheWork.totalUsd + s.learningUsd;
  return { variableCostUsd: Number(variable.toFixed(2)), at50: Number(requiredPrice(variable, 0.5).toFixed(2)), at70: Number(requiredPrice(variable, 0.7).toFixed(2)) };
}
