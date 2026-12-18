// Lab 43: the worker's words for each status (43.1, "What does the worker say back?"). The status is for the worker;
// the words are for the person: what happened, and what comes next. A request is never "done" here.
type Status = {
  status: string; request?: { kind: string; args: Record<string, any> }; reason?: string; check?: number;
  offer?: { text: string }; can_clear?: string[]; condition?: string; approval?: { approvers?: string[]; revision?: number }; command_id?: string;
};
const NAMES: Record<string, string> = { kamran: "Kamran", "farah.malik": "Farah" };

function what(r?: Status["request"]) {
  const a = r?.args ?? {};
  switch (r?.kind) {
    case "setpoint": return `set the cold room to ${Number(a.setpoint_c).toFixed(1)} °C`;
    case "compressor": return a.mode === "off" ? "switch the compressor off" : "put the compressor back on auto";
    case "defrost": return `defrost the coil for ${a.minutes} minutes`;
    case "fan": return "restart the fan";
    default: return "do that";
  }
}
const either = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`);

export function say(s: Status): string {
  const doing = what(s.request);
  switch (s.status) {
    case "refused":
      if (s.check === 2) {
        const who = s.can_clear?.length ? s.can_clear : ["a person on the resume list"];
        const first = who[0];
        return `I can't ${doing}: the stop is latched. Only ${either(who)} can clear it, with a resume signed on their own phone; I can't sign it for them. Shall I send ${first} a request to clear the stop?`;
      }
      return `I can't ${doing}: ${s.reason}.${s.offer ? ` I can do it once the room is ${s.offer.text}. Shall I?` : ""}`;
    case "waiting_for_condition":
      return `I'll ${doing} when the room is ${s.condition}. I'll tell you when I do.`;
    case "waiting_for_approval": {
      const who = (s.approval?.approvers ?? []).map((p) => NAMES[p] ?? p);
      return `${either(who)} needs to approve this. I've sent the request with the room's current state (revision ${s.approval?.revision}).`;
    }
    case "passed":
      return `I've asked the cold room to ${doing} (command ${s.command_id}). I'll confirm when the device reports it.`;
    default:
      return `The request is ${s.status}.`;
  }
}
