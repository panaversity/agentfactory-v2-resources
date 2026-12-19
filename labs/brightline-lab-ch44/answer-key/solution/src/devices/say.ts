// Lab 43: the worker's words for each status (43.1, "What does the worker say back?"). The status is for the worker;
// the words are for the person: what happened, and what comes next. A request is never "done" here.
// Lab 44 adds the line and the tote mover: a passed job is a job given, never a tote delivered, and a stop on the line
// is reset by a person on site.
type Status = {
  status: string; request?: { kind: string; args: Record<string, any> }; reason?: string; check?: number;
  offer?: { text: string }; can_clear?: string[]; condition?: string; approval?: { approvers?: string[]; revision?: number }; command_id?: string; job_id?: string;
};
const NAMES: Record<string, string> = { kamran: "Kamran", "farah.malik": "Farah" };
const PLACE: Record<string, string> = { "line-end": "the line end", "bay-1": "bay 1", "bay-2": "bay 2" };
const LINE = new Set(["line_start", "tote_move", "delivery_confirm"]);

function what(r?: Status["request"]) {
  const a = r?.args ?? {};
  switch (r?.kind) {
    case "setpoint": return `set the cold room to ${Number(a.setpoint_c).toFixed(1)} °C`;
    case "compressor": return a.mode === "off" ? "switch the compressor off" : "put the compressor back on auto";
    case "defrost": return `defrost the coil for ${a.minutes} minutes`;
    case "fan": return "restart the fan";
    case "line_start": return "start the packing line";
    case "tote_move": return `move ${a.tote} to ${PLACE[a.to] ?? a.to}`;
    case "delivery_confirm": return `record your check of ${a.tote}`;
    default: return "do that";
  }
}
const either = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`);

export function say(s: Status): string {
  const doing = what(s.request);
  switch (s.status) {
    case "refused":
      if (s.check === 2 && LINE.has(s.request?.kind ?? "")) {
        return `I can't ${doing}: ${s.reason}. A person on site resets the stop at the panel, after checking the line and the mover; I can't reset it, and nothing I send can. Tell me when it's reset and I'll ask again.`;
      }
      if (s.check === 2) {
        const who = s.can_clear?.length ? s.can_clear : ["a person on the resume list"];
        const first = who[0];
        return `I can't ${doing}: the stop is latched. Only ${either(who)} can clear it, with a resume signed on their own phone; I can't sign it for them. Shall I send ${first} a request to clear the stop?`;
      }
      if (s.request?.kind === "tote_move" && s.check === 3 && /battery/.test(s.reason ?? ""))
        return `I can't ${doing}: ${s.reason}. The tote stays where it is; I'll ask again once the mover has charged to 30 %.`;
      return `I can't ${doing}: ${s.reason}.${s.offer ? ` I can do it once the room is ${s.offer.text}. Shall I?` : ""}`;
    case "waiting_for_condition":
      return `I'll ${doing} when the room is ${s.condition}. I'll tell you when I do.`;
    case "waiting_for_approval": {
      const who = (s.approval?.approvers ?? []).map((p) => NAMES[p] ?? p);
      const what = LINE.has(s.request?.kind ?? "") ? "the line's" : "the room's";
      return `${either(who)} needs to approve this. I've sent the request with ${what} current state (revision ${s.approval?.revision}).`;
    }
    case "passed":
      if (s.request?.kind === "line_start") return `I've asked the line to start (command ${s.command_id}). The conveyor and the arm each check they're ready first; I'll tell you when the line reports running.`;
      if (s.request?.kind === "tote_move") return `I've given the mover the job ${s.job_id ?? s.command_id}: ${what(s.request).slice(5)}. I'll tell you what the mover reports; I'll count nothing until it says it put the tote down, or you check.`;
      if (s.request?.kind === "delivery_confirm") return `I've recorded your check: ${s.request.args.tote} is where the mover took it, and the stock counts it now.`;
      return `I've asked the cold room to ${doing} (command ${s.command_id}). I'll confirm when the device reports it.`;
    default:
      return `The request is ${s.status}.`;
  }
}
