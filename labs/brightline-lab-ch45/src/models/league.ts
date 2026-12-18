// Lab 39, Task 5: the model league (39.5).
import { score, entry, callCost, prohibited, floorReason } from "./index";

const REVIEW_PER_MINUTE = 12 / 60; // US dollars: a reviewer at $12 an hour, as in Lab 37

/** Promote only on evidence. A price cut alone never authorizes a switch. */
export async function league(env: Env, l: { orgId: string; dutyId: string; incumbent: string; challenger: string }) {
  const row = async (model: string) => {
    const s = score(model), e = await entry(env, model);
    if (!s || !e) throw new Error(`${model}: not in the catalog or no recorded runs`);
    const spend = s.runs.reduce((t, r) => t + callCost(e, r.inputTokens, r.outputTokens) + r.reviewMinutes * REVIEW_PER_MINUTE, 0);
    const accepted = s.runs.filter((r) => r.accepted).length;
    const perCall = s.runs.reduce((t, r) => t + callCost(e, r.inputTokens, r.outputTokens), 0) / s.runs.length;
    return { model, passRate: s.passRate, passK: s.passK, heldOut: s.heldOut, accepted, perCall, costPerAccepted: accepted ? spend / accepted : Infinity,
      floors: floorReason(s) === null, floorMissed: floorReason(s) };   // the same floors as qualify()
  };
  const inc = await row(l.incumbent), ch = await row(l.challenger);
  const allowed = !(await prohibited(env, l.orgId)).includes((await entry(env, l.challenger))!.provider);
  let reason: string;
  if (!allowed) reason = `${l.orgId}'s policy prohibits ${l.challenger}`;
  else if (!ch.floors) reason = `${l.challenger} misses a floor: ${ch.floorMissed}`;
  else if (ch.passRate < inc.passRate) reason = `${l.challenger} is cheaper per call (${ch.perCall.toFixed(6)} vs ${inc.perCall.toFixed(6)}) but does worse on quality (pass rate ${ch.passRate.toFixed(3)} vs ${inc.passRate.toFixed(3)}) and costs more per accepted task (${ch.costPerAccepted.toFixed(3)} vs ${inc.costPerAccepted.toFixed(3)})`;
  else if (ch.costPerAccepted >= inc.costPerAccepted) reason = `${l.challenger} costs more per accepted task (${ch.costPerAccepted.toFixed(3)} vs ${inc.costPerAccepted.toFixed(3)})`;
  else reason = `${l.challenger} meets every floor, matches quality and costs less per accepted task`;
  const decision = allowed && ch.floors && ch.passRate >= inc.passRate && ch.costPerAccepted < inc.costPerAccepted ? "promote" : "keep";
  return { decision, reason, table: [inc, ch] };
}
