# Lab 42 fixtures. Run from the lab folder (labs/brightline-lab-ch42):
#   python3 ../../tools/brightline-lab-ch42/fixtures.py
# Writes fixtures/gap.jsonl (the cold room's events from 13:55 to 14:15 on the reference day, Wednesday 9 June 2027,
# Pakistan time, +05:00) and the blast chiller's starting folder (machines/blast-chiller/folder/), then checks the
# figures that Chapter 42, LAB.md and the answer keys quote, and fails loudly if one is off.
import json, os

DAY = "2027-06-09T"
def t(hms):
    return f"{DAY}{hms}+05:00"
def sec(hms):
    h, m, s = (int(x) for x in hms.split(":")); return h * 3600 + m * 60 + s

# The device's monotonic clock: 26,940,512 ms at 07:30:00 (Chapter 42, 42.1), so 50,340,512 at 14:00:00 (42.3).
MONO_0730 = 26_940_512
def mono(hms):
    return MONO_0730 + (sec(hms) - sec("07:30:00")) * 1000

temps = {  # 13:55 .. 14:15, one a minute. 13:55 to 13:59 as in Lab 41's reference day; 14:00 3.6 to 14:09 4.4 (42.3)
    "13:55": 3.4, "13:56": 3.5, "13:57": 3.5, "13:58": 3.6, "13:59": 3.6,
    "14:00": 3.6, "14:01": 3.7, "14:02": 3.8, "14:03": 3.8, "14:04": 3.9,
    "14:05": 4.0, "14:06": 4.1, "14:07": 4.2, "14:08": 4.3, "14:09": 4.4,
    "14:10": 4.3, "14:11": 4.1, "14:12": 3.9, "14:13": 3.8, "14:14": 3.7, "14:15": 3.6,
}

events = []
def ev(hms, **kw):
    events.append({"at": t(hms), **kw})

for hm, c in temps.items():
    hms = hm + ":00"
    if hms == "14:00:00":
        ev(hms, type="router", power="off", note="The warehouse router loses power. The device's link is gone at once; the twin has not noticed yet")
    ev(hms, type="reading", celsius=c, mono_ms=mono(hms))
    if hms == "14:00:00":
        ev("14:00:30", type="worker_command", id="cmd-1400-setpoint", target="setpoint_c", value=3.5,
           decided_on_revision=1, expires_at=t("14:01:30"), note="Accepted: the twin still thinks the link is up. It never reaches the device, and expires during the gap")
        ev("14:00:41", type="twin", event="link_closed", note="The twin sees the link close: the device's pings stopped")
    if hms == "14:03:00":
        ev("14:03:12", type="worker_command", id="cmd-1403-fan", target="fan", value="low",
           decided_on_revision=2, expires_at=t("14:04:12"), note="Fan to low, sent while the device is offline")
    if hms == "14:10:00":
        ev("14:10:22", type="router", power="on", note="The router is back; the device reconnects at once")
        ev("14:10:30", type="worker_command", id="cmd-1410-setpoint", target="setpoint_c", value=3.0,
           decided_on_revision=2, expires_at=t("14:11:30"), note="Setpoint 3.0, decided on the picture from before the gap")

events.sort(key=lambda e: e["at"])  # stable: same-second events keep their order
os.makedirs("fixtures", exist_ok=True)
with open("fixtures/gap.jsonl", "w") as fh:
    for e in events:
        fh.write(json.dumps(e, ensure_ascii=False) + "\n")

# The blast chiller's shared folder, as the lab starts: idle, its controller last wrote its status at 14:20:00.
folder = "machines/blast-chiller/folder"
os.makedirs(folder, exist_ok=True)
settings = {"mode": "idle", "setpoint_c": 3, "cycle_minutes": 90, "door_release_after_min": None}
status = {"written_at": t("14:20:00"), "mode": "idle", "setpoint_c": 3, "cabinet_c": 6.0, "core_c": 7.5,
          "cycle_elapsed_s": 0, "door": "shut", "lock": "unlocked", "alarm": None}
for name, v in (("settings.json", settings), ("status.json", status)):
    with open(os.path.join(folder, name), "w") as fh:
        fh.write(json.dumps(v, indent=2) + "\n")

# ---- Checks: the figures the chapter and the keys quote ----
R = [e for e in events if e["type"] == "reading"]
assert len(R) == 21, len(R)
assert mono("07:30:00") == 26_940_512
assert [r["mono_ms"] for r in R if r["at"] in (t("14:00:00"), t("14:01:00"), t("14:09:00"))] == [50_340_512, 50_400_512, 50_880_512]
off = next(e for e in events if e["type"] == "router" and e["power"] == "off")["at"]
on = next(e for e in events if e["type"] == "router" and e["power"] == "on")["at"]
assert (off, on) == (t("14:00:00"), t("14:10:22"))
kept = [r for r in R if off <= r["at"] < on]          # taken while the device had no link
gap = [r for r in kept if r["at"] <= t("14:09:00")]
assert [r["at"][11:16] for r in gap] == [f"14:0{i}" for i in range(10)], gap
assert (gap[0]["celsius"], gap[-1]["celsius"]) == (3.6, 4.4)
assert [r["at"][11:16] for r in kept] == [f"14:0{i}" for i in range(10)] + ["14:10"], "the 14:10:00 reading is kept too"
assert all(2.0 <= r["celsius"] <= 5.0 for r in R), "in range all along: no rule acts"
closed = next(e for e in events if e["type"] == "twin")["at"]
assert closed == t("14:00:41")
cmds = {e["id"]: e for e in events if e["type"] == "worker_command"}
assert cmds["cmd-1403-fan"]["at"] == t("14:03:12") and closed < cmds["cmd-1403-fan"]["at"] < on, "14:03 is inside the gap"
assert closed > cmds["cmd-1400-setpoint"]["at"] > off, "14:00:30: the router is off, the twin doesn't know yet"
assert off < cmds["cmd-1400-setpoint"]["expires_at"] < on, "it expires during the gap"
assert cmds["cmd-1410-setpoint"]["at"] > on and cmds["cmd-1410-setpoint"]["decided_on_revision"] == cmds["cmd-1403-fan"]["decided_on_revision"]
print(f"ok: {len(events)} events, {len(R)} readings; router off {off[11:19]} to {on[11:19]}, twin sees the close at {closed[11:19]}; "
      f"{len(gap)} readings 14:00 to 14:09 ({gap[0]['celsius']} to {gap[-1]['celsius']} °C), {len(kept)} kept in all; "
      f"mono at 14:00:00 {R[5]['mono_ms']:,}")
