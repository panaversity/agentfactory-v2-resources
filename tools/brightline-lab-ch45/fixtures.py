# Lab 45 fixtures. Run from the lab folder (labs/brightline-lab-ch45):
#   python3 ../../tools/brightline-lab-ch45/fixtures.py
# Writes, for Thursday 10 June 2027, the day after the reference day, Pakistan time (+05:00):
#   fixtures/site.yaml            Lahore Foods' warehouse: the 24 devices behind the gateway, each with its kind, how it
#                                 talks to the gateway (mqtt, ble or driver) and its area. No key, no password: the kit
#                                 makes those on the laptop when it runs
#   fixtures/thursday.jsonl       06:00 to 18:30: one reading a minute from every device, the 25th tag (06:05), the
#                                 outage (14:00 to 14:40), the cloud's command at 14:15, dry-tag-11 silent after 17:12
#                                 and the update staged at 18:00
#   firmware/cold-room-*.json     the cold-room board's firmware images, 1.3.1, 1.3.2 and 1.4.0 (unsigned: the kit and
#                                 the learner sign them with keys made outside the folder)
#   harness/cold-room-faults.yaml the six faults the cold-room board's budgets are measured under (Task 6)
# then checks the figures Chapter 45, LAB.md and the answer keys quote, and fails loudly if one is off.
#
# Timing inside each minute: the boards publish at :00 (cold rooms, the site sensors, the chiller's status file), the
# line and the mover at :45, the tags broadcast at :20. So the fleet view at 18:04:10 shows the cold rooms' 18:04
# reading, the line's and the tags' 18:03, and dry-tag-11's 17:12:20, 51 min 50 s earlier: "52 minutes".
import json, os, random

DAY = "2027-06-10"
START, END = 6 * 60, 18 * 60 + 30          # minutes of the day, both included
rnd = random.Random(45)

def iso(minute, sec=0, day=DAY):
    return f"{day}T{minute // 60:02d}:{minute % 60:02d}:{sec:02d}+05:00"

def M(hm):
    h, m = hm.split(":"); return int(h) * 60 + int(m)

# ---- The site: 24 devices ----
TAGS = [f"dry-tag-{i:02d}" for i in range(1, 13)]
DEVICES = (
    [dict(id=t, kind="dry-tag", via="ble", area="dry-store", firmware="0.9.1") for t in TAGS] + [
    dict(id="dry-store-door-1", kind="sensor-board", via="mqtt", area="dry-store", firmware="1.1.0"),
    dict(id="dry-store-humidity-1", kind="sensor-board", via="mqtt", area="dry-store", firmware="1.1.0"),
    dict(id="cold-room-1", kind="cold-room-board", via="mqtt", area="cold-rooms", firmware="1.3.2"),
    dict(id="cold-room-2", kind="cold-room-board", via="mqtt", area="cold-rooms", firmware="1.3.2"),
    dict(id="blast-chiller-1", kind="blast-chiller", via="driver", area="cold-rooms", firmware="maker's", note="the BC-20 of Lab 42: its driver runs on the gateway"),
    dict(id="line-conveyor", kind="line-board", via="mqtt", area="packing-line", firmware="1.3.2"),
    dict(id="line-arm", kind="line-board", via="mqtt", area="packing-line", firmware="1.3.2"),
    dict(id="tote-mover-1", kind="tote-mover", via="mqtt", area="packing-line", firmware="maker's", note="the maker's firmware; its jobs go through the maker's interface (Lab 44)"),
    dict(id="dispatch-door-1", kind="sensor-board", via="mqtt", area="dispatch-bay", firmware="1.1.0"),
    dict(id="dispatch-door-2", kind="sensor-board", via="mqtt", area="dispatch-bay", firmware="1.1.0"),
    dict(id="dispatch-scale-1", kind="sensor-board", via="mqtt", area="dispatch-bay", firmware="1.1.0"),
    dict(id="power-meter-1", kind="sensor-board", via="mqtt", area="site", firmware="1.1.0"),
])
assert len(DEVICES) == 24 and len({d["id"] for d in DEVICES}) == 24
STRANGER = "tag-c4e7"
OUT0, OUT1 = M("14:00"), M("14:40")
QUIET_TAG, QUIET_FROM = "dry-tag-11", M("17:12")

def site_yaml():
    lines = [
        "# Lahore Foods' warehouse, Thursday 10 June 2027: the 24 devices behind the gateway, enrolled by Kamran before",
        "# the day. The lab ships this file. It holds no key and no password: the kit makes each device's on your laptop.",
        "#   via: mqtt   publishes on its own topics through the gateway's broker, with its own password",
        "#        ble    a Bluetooth tag: broadcasts a reading with a short code made with its own key",
        "#        driver read by a driver that runs on the gateway (the blast chiller's shared folder, Lab 42)",
        "site: lahore-wh1",
        "org: lahore-foods",
        "topics: site/lahore-wh1/dev/<device>/reading and site/lahore-wh1/dev/<device>/cmd",
        "enrolled_by: kamran",
        "devices:",
    ]
    for d in DEVICES:
        extra = f", note: \"{d['note']}\"" if "note" in d else ""
        lines.append(f"  - {{ id: {d['id']}, kind: {d['kind']}, via: {d['via']}, area: {d['area']}, firmware: \"{d['firmware']}\"{extra} }}")
    return "\n".join(lines) + "\n"

# ---- Values ----
def wobble(base, amp, period, m, phase=0):
    # a slow, deterministic wave plus a little noise, rounded to 0.1
    import math
    return round(base + amp * math.sin((m + phase) / period) + rnd.choice([-0.1, 0, 0, 0.1]), 1)

events = []
def ev(minute, sec, type_, **kw):
    events.append({"at": iso(minute, sec), "type": type_, **kw})

events.append({"at": iso(START), "type": "gateway", "event": "start", "note": "the gateway starts and finds 24 enrolled devices"})

seq = {d["id"]: 0 for d in DEVICES}
tag_base = {t: 23.0 + 0.12 * i for i, t in enumerate(TAGS)}
battery = {t: 95 - 2 * i for i, t in enumerate(TAGS)}
battery["dry-tag-07"] = 71
battery["dry-tag-11"] = 64

def door1_open(m):  # dispatch-door-1: open 14:20 to 14:31 (a delivery), alarm after 5 minutes, again every 2 minutes
    return M("14:20") <= m <= M("14:31")

for m in range(START, END + 1):
    # 1. The boards at :00
    for d in DEVICES:
        i = d["id"]
        if d["via"] != "mqtt" or d["kind"] in ("line-board", "tote-mover"):
            continue
        seq[i] += 1
        r = {}
        if i == "cold-room-1":
            c = wobble(3.45, 0.15, 9, m)
            if m in (M("18:00"), M("18:01"), M("18:02"), M("18:03"), M("18:04")):
                c = 3.4
            r = {"celsius": c, "door": "shut", "compressor": "on", "fw": "1.3.2", "free_kb": 182, "restarts_7d": 0}
        elif i == "cold-room-2":
            c = wobble(3.85, 0.12, 11, m, 4)
            if m == M("18:04"):
                c = 3.9
            r = {"celsius": c, "door": "shut", "compressor": "on", "fw": "1.3.2", "free_kb": 181, "restarts_7d": 0}
        elif i in ("dry-store-door-1", "dispatch-door-2"):
            r = {"door": "shut", "fw": "1.1.0", "free_kb": 203, "restarts_7d": 0}
        elif i == "dispatch-door-1":
            r = {"door": "open" if door1_open(m) else "shut", "fw": "1.1.0", "free_kb": 203, "restarts_7d": 0}
            if m in (M("14:25"), M("14:27"), M("14:29"), M("14:31")):
                r["alarm"] = "door open more than 5 minutes"
        elif i == "dry-store-humidity-1":
            r = {"rh_pct": int(41 + (m % 7) // 3), "fw": "1.1.0", "free_kb": 205, "restarts_7d": 0}
            if m in (M("15:40"), M("15:41")):
                r = {"rh_pct": None, "fault": "humidity sensor not responding", "fw": "1.1.0", "free_kb": 205, "restarts_7d": 0}
        elif i == "dispatch-scale-1":
            r = {"kg": 0.0 if not (M("14:20") <= m <= M("14:31")) else 48.0, "fw": "1.1.0", "free_kb": 201, "restarts_7d": 0}
        elif i == "power-meter-1":
            r = {"kw": round(17.5 + 1.5 * ((m // 30) % 3), 1), "fw": "1.1.0", "free_kb": 204, "restarts_7d": 0}
        ev(m, 0, "mqtt", device=i, seq=seq[i], reading=r)
    # The blast chiller writes its status file at :00; the gateway's driver reads it.
    seq["blast-chiller-1"] += 1
    chilling = M("10:00") <= m < M("11:30")
    ev(m, 0, "chiller", device="blast-chiller-1", status={
        "written_at": iso(m), "mode": "chill" if chilling else "idle", "setpoint_c": 3,
        "cabinet_c": round(2.0 + (m % 5) * 0.2, 1) if chilling else 6.0, "core_c": round(max(3.0, 60 - (m - M("10:00")) * 0.6), 1) if chilling else 7.5,
        "cycle_elapsed_s": (m - M("10:00")) * 60 if chilling else 0, "door": "shut", "lock": "locked" if chilling else "unlocked", "alarm": None})
    # 2. The tags at :20
    for t in TAGS:
        if t == QUIET_TAG and m > QUIET_FROM:
            continue
        c = wobble(tag_base[t], 0.35, 40, m, TAGS.index(t) * 7)
        if t == "dry-tag-07" and m == M("18:03"): c = 23.6
        if t == QUIET_TAG and m == QUIET_FROM: c = 24.0
        assert c < 25.0, (t, m, c)
        if m % 60 == 0 and battery[t] > 0 and t not in ("dry-tag-07", "dry-tag-11"):
            pass
        seq[t] += 1
        ev(m, 20, "ble", tag=t, celsius=c, battery_pct=battery[t], fw="0.9.1")
    if M("06:05") <= m <= M("06:29"):
        ev(m, 20, "ble", tag=STRANGER, celsius=wobble(19.0, 0.3, 10, m), battery_pct=100, fw="2.0.4", note="the 25th tag: not enrolled" if m == M("06:05") else None)
    # 3. The line and the mover at :45
    running = M("09:00") <= m < M("10:40")
    for i, kb in (("line-conveyor", 171), ("line-arm", 164)):
        seq[i] += 1
        r = {"state": "running" if running else "idle", "fw": "1.3.2", "free_kb": kb, "restarts_7d": 1 if i == "line-arm" else 0}
        if i == "line-arm":
            r["last_restart"] = {"at": "2027-06-09T09:40:12+05:00", "why": "sensor fault"}
        ev(m, 45, "mqtt", device=i, seq=seq[i], reading=r)
    seq["tote-mover-1"] += 1
    ev(m, 45, "mqtt", device="tote-mover-1", seq=seq["tote-mover-1"], reading={"state": "idle", "place": "line-end", "battery_pct": 80, "fw": "4.2.0"})
    # 4. The day's events
    if m == OUT0:
        events.insert(len(events), {"at": iso(m, 0), "type": "link", "up": False, "note": "the internet is down: the gateway's link to the twin"})
    if m == OUT1:
        events.append({"at": iso(m, 0), "type": "link", "up": True})

# The cloud's command during the outage, and the update at 18:00
events.append({"at": iso(M("14:15")), "type": "command", "id": "cmd-1415-cold-room-2", "device": "cold-room-2", "value": {"setpoint_c": 3.0},
               "from": "farah.malik", "expires_at": iso(M("14:16")), "note": "Farah's worker asks for a lower setpoint while the link is down"})
events.append({"at": iso(M("18:00")), "type": "stage", "board": "cold-room-board", "version": "1.4.0", "plan": "45.3", "by": "kamran",
               "note": "1.4.0 goes to one cold-room board first"})

# Order: by time; at the same time the gateway and link events first, then the file's order.
FIRST = {"gateway": 0, "link": 1}
events = [e for e in events]
for e in events:
    if e.get("note") is None and "note" in e: del e["note"]
events.sort(key=lambda e: (e["at"], FIRST.get(e["type"], 2)))

with open("fixtures/thursday.jsonl", "w") as f:
    for e in events:
        f.write(json.dumps(e, separators=(", ", ": ")) + "\n")
with open("fixtures/site.yaml", "w") as f:
    f.write(site_yaml())

# ---- Firmware images ----
os.makedirs("firmware", exist_ok=True)
def image(version, thermo, read, built, size, free, changes):
    return {"board": "cold-room-board", "version": version, "built": built, "size_bytes": size,
            "free_at_start_bytes": free, "libraries": {"rules": "device/rules 1.3", "thermo": thermo},
            "code": {"read_temperature": read}, "changes": changes}
IMAGES = {
    "1.3.1": image("1.3.1", "2.4.1", "thermo::read(&sensor)", "2027-05-12", 1_204_224, 186_880,
                   ["The door alarm repeats every 60 seconds (a known bug, fixed in 1.3.2)"]),
    "1.3.2": image("1.3.2", "2.4.1", "thermo::read(&sensor)", "2027-05-26", 1_210_112, 186_368,
                   ["Fixes the door alarm repeating every 60 seconds instead of every 120 (now matches the reference file)"]),
    "1.4.0": image("1.4.0", "3.0.0", "thermo::read(&sensor)", "2027-06-10", 1_268_736, 185_344,
                   ["Updates the temperature library, thermo, from 2.4.1 to 3.0.0: faster reads", "Logs the compressor's run time each hour"]),
}
for v, img in IMAGES.items():
    with open(f"firmware/cold-room-{v}.json", "w") as f:
        f.write(json.dumps(img, indent=2) + "\n")

# ---- The cold-room board's six faults (Task 6's budgets) ----
FAULTS = """# The six faults the cold-room board's budgets are measured under (Lab 45, Task 6). The lab ships this file.
# Each is added to the reference day (fixtures/reference-day.jsonl, Wednesday 9 June 2027) at a fixed time, so a
# budget run is the same every time: the day with all six. The cold room's own six, standing in for 44.4's.
day: fixtures/reference-day.jsonl
faults:
  - id: door_held_open
    says: The cold room's door is held open for 7 minutes
    events:
      - { at: "09:10:00", type: door, open: true }
      - { at: "09:17:00", type: door, open: false }
  - id: sensor_stale
    says: The temperature sensor stops answering for 5 minutes
    remove_readings: ["10:00:00", "10:05:00"]   # the readings from, and before, these times are not taken
  - id: impossible_reading
    says: The sensor returns 85.0 °C once
    events:
      - { at: "10:30:30", type: reading, celsius: 85.0 }
  - id: link_cut
    says: The link to the gateway is cut for 10 minutes; the board keeps its readings and sends them after
    events:
      - { at: "11:40:00", type: link, up: false }
      - { at: "11:50:00", type: link, up: true }
  - id: power_dip
    says: The board loses power for a moment and restarts
    events:
      - { at: "12:30:30", type: restart }
  - id: stop_button
    says: Kamran presses the stop, and resets it on site two minutes later
    events:
      - { at: "13:10:00", type: button, button: stop, by: kamran }
      - { at: "13:12:00", type: reset, by: kamran, on_site: true }
"""
with open("harness/cold-room-faults.yaml", "w") as f:
    f.write(FAULTS)

# ---- Checks: the figures the chapter, LAB.md and the keys quote ----
rows = [json.loads(l) for l in open("fixtures/thursday.jsonl")]
assert rows[0]["type"] == "gateway" and rows[0]["at"] == "2027-06-10T06:00:00+05:00"
assert rows[-1]["at"] <= "2027-06-10T18:30:45+05:00"
def dev_of(r):
    return r.get("device") or r.get("tag")
enrolled = {d["id"] for d in DEVICES}
first10 = {dev_of(r) for r in rows if r["type"] in ("mqtt", "ble", "chiller") and r["at"] < iso(M("06:10"))}
assert enrolled <= first10 and first10 - enrolled == {STRANGER}, first10 - enrolled
stranger = [r for r in rows if r.get("tag") == STRANGER]
assert stranger[0]["at"] == "2027-06-10T06:05:20+05:00" and len(stranger) == 25
in_outage = [r for r in rows if r["type"] in ("mqtt", "ble", "chiller") and dev_of(r) in enrolled and iso(OUT0) <= r["at"] < iso(OUT1)]
assert len(in_outage) == 960 == 24 * 40, len(in_outage)
assert sum(1 for r in in_outage) * 150 == 144_000
per_dev = {}
for r in in_outage:
    per_dev[dev_of(r)] = per_dev.get(dev_of(r), 0) + 1
assert set(per_dev.values()) == {40} and len(per_dev) == 24
assert [r["up"] for r in rows if r["type"] == "link"] == [False, True]
assert [r["at"][11:16] for r in rows if r["type"] == "link"] == ["14:00", "14:40"]
cmd = [r for r in rows if r["type"] == "command"]
assert len(cmd) == 1 and cmd[0]["at"][11:16] == "14:15"
two_hours = [r for r in rows if r["type"] in ("mqtt", "ble", "chiller") and dev_of(r) in enrolled and iso(OUT0) <= r["at"] < iso(M("16:00"))]
assert len(two_hours) == 2880, len(two_hours)
alarms = [r for r in two_hours if r["type"] == "mqtt" and ("alarm" in r["reading"] or "fault" in r["reading"])]
assert [(dev_of(r), r["at"][11:16]) for r in alarms] == [("dispatch-door-1", "14:25"), ("dispatch-door-1", "14:27"), ("dispatch-door-1", "14:29"),
                                                         ("dispatch-door-1", "14:31"), ("dry-store-humidity-1", "15:40"), ("dry-store-humidity-1", "15:41")], alarms
assert all(r["celsius"] < 25.0 for r in two_hours if r["type"] == "ble")
quiet = [r for r in rows if r.get("tag") == QUIET_TAG]
assert quiet[-1]["at"] == "2027-06-10T17:12:20+05:00" and quiet[-1]["celsius"] == 24.0
from datetime import datetime
gone = datetime.fromisoformat("2027-06-10T18:04:10+05:00") - datetime.fromisoformat(quiet[-1]["at"])
assert round(gone.total_seconds() / 60) == 52, gone
t07 = [r for r in rows if r.get("tag") == "dry-tag-07" and r["at"].startswith("2027-06-10T18:03")]
assert t07[0]["celsius"] == 23.6 and t07[0]["battery_pct"] == 71
c1 = {r["at"][11:16]: r["reading"]["celsius"] for r in rows if r.get("device") == "cold-room-1" and r["type"] == "mqtt"}
assert c1["18:00"] == 3.4 and c1["18:02"] == 3.4 and c1["18:04"] == 3.4
assert round(3.4 * 9 / 5 + 32, 1) == 38.1        # what 1.4.0's thermo 3.0 reads: 3.4 °C as °F
c2 = {r["at"][11:16]: r["reading"]["celsius"] for r in rows if r.get("device") == "cold-room-2" and r["type"] == "mqtt"}
assert c2["18:04"] == 3.9
stage = [r for r in rows if r["type"] == "stage"]
assert len(stage) == 1 and stage[0]["at"][11:16] == "18:00" and stage[0]["version"] == "1.4.0"
arm = [r for r in rows if r.get("device") == "line-arm"][-1]["reading"]
assert arm["free_kb"] == 164 and arm["restarts_7d"] == 1 and arm["last_restart"]["why"] == "sensor fault"
assert IMAGES["1.3.2"]["size_bytes"] < 1_600_000 and IMAGES["1.3.2"]["free_at_start_bytes"] // 1024 == 182
size = os.path.getsize("fixtures/thursday.jsonl")
print(f"fixtures: {len(rows)} lines ({size:,} bytes), 24 devices + {STRANGER}; outage 960 readings; two hours 2,880 with "
      f"{len(alarms)} alarms and faults; dry-tag-11 quiet from 17:12:20; checks passed")
