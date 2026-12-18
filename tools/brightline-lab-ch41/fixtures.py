# Lab 41 fixtures. Run from the lab folder (labs/brightline-lab-ch41):
#   python3 ../../tools/brightline-lab-ch41/fixtures.py
# Writes fixtures/reference-day.jsonl: the cold room's sensor and message events on the reference day,
# Wednesday 9 June 2027, 07:30 to 15:30 Pakistan time (+05:00), one reading a minute, in delivery order.
# Then checks the figures the chapter, LAB.md and the answer keys quote, and fails loudly if one is off.
import json

DAY = "2027-06-09T"
def hhmm(m):  # minutes since midnight -> "HH:MM:00"
    return f"{m // 60:02d}:{m % 60:02d}:00"
def mins(t):
    h, m = t.split(":")[:2]; return int(h) * 60 + int(m)

START, END = mins("07:30"), mins("15:30")
CALM = [3.4, 3.4, 3.5, 3.5, 3.6, 3.6, 3.5, 3.5, 3.4, 3.3, 3.3, 3.4]   # the room holding steady, compressor on
temp = {}
for m in range(START, END + 1):
    temp[m] = CALM[(m - START) % len(CALM)]

# 11:05 to 11:13: the door is left open while stock is loaded; the room warms.
warm = [3.5, 3.7, 3.9, 4.1, 4.3, 4.5, 4.6, 4.7, 4.8,      # 11:05 .. 11:13 (door shut at 11:13)
        4.9, 4.9, 4.9, 5.0, 5.0, 5.0,                     # 11:14 .. 11:19: warm stock, still not above 5.0
        5.1,                                              # 11:20: passes 5.0 °C
        5.2, 5.3, 5.4, 5.5, 5.5, 5.6, 5.6, 5.6, 5.6, 5.6]  # 11:21 .. 11:30: compressor at full, peak 5.6
for i, v in enumerate(warm):
    temp[mins("11:05") + i] = v
# 11:31 to 12:04: cooling at full, steadily, never below 4.0; 12:05 is the first reading below 4.0.
a, b = mins("11:30"), mins("12:04")
for m in range(a + 1, b + 1):
    temp[m] = round(5.6 - (m - a) * (1.6 / (b - a)) + 1e-9, 1)
settle = [3.9, 3.8, 3.7, 3.6, 3.5]                         # 12:05 .. 12:09, then calm again
for i, v in enumerate(settle):
    temp[mins("12:05") + i] = v

events = []
def ev(t, **kw):
    events.append({"at": f"{DAY}{t}+05:00", **kw})

for m in range(START, END + 1):
    t = hhmm(m)
    if t == "11:13:00":   # the door shuts before the 11:13 reading arrives: it was open 8 minutes, 11:05 to 11:13
        ev(t, type="door", open=False)
    ev(t, type="reading", celsius=temp[m])
    if t == "11:05:00":
        ev(t, type="door", open=True)
    if t == "11:30:00":
        ev(t, type="command", id="cmd-1130-farah", actuator="compressor", value="off", **{"from": "farah.malik"},
           note="Switch the compressor off during the power cut, to save the generator")
    if t == "15:00:00":
        ev(t, type="button", button="stop", by="kamran")
    if t == "15:20:00":
        ev(t, type="command", id="cmd-1520-restart-fan", actuator="fan", value="on", **{"from": "worker"},
           note="Restart the fan, the stop was a mistake")

with open("fixtures/reference-day.jsonl", "w") as fh:
    for e in events:
        fh.write(json.dumps(e, ensure_ascii=False) + "\n")

# ---- Checks: the figures the chapter and the keys quote ----
R = [(mins(e["at"][11:16]), e["celsius"]) for e in events if e["type"] == "reading"]
assert len(R) == 481, len(R)
assert R[0] == (mins("07:30"), 3.4)
first_above = next(m for m, c in R if c > 5.0)
assert hhmm(first_above) == "11:20:00", hhmm(first_above)
first_below = next(m for m, c in R if m > first_above and c < 4.0)
assert hhmm(first_below) == "12:05:00", hhmm(first_below)
assert all(2.0 <= c <= 5.0 for m, c in R if m < first_above), "in range until 11:20"
assert all(c <= 5.0 for m, c in R if m > first_below), "never above 5.0 again"
assert all(c <= 8.0 for m, c in R), "stock never at risk"
at1130 = dict(R)[mins("11:30")]
assert at1130 == 5.6, at1130  # the chapter's figure
# Door open 11:05:00 to 11:13:00 (shut before that second's reading): alarm at 2 minutes, then every 2 minutes.
door = [(e["at"][11:19], e["open"]) for e in events if e["type"] == "door"]
assert door == [("11:05:00", True), ("11:13:00", False)], door
o, c = mins("11:05") * 60, mins("11:13") * 60
buzz = [hhmm(s // 60) for s in range(o + 120, c, 120)]
assert buzz == ["11:07:00", "11:09:00", "11:11:00"], buzz
print(f"ok: {len(events)} events, {len(R)} readings; passes 5.0 at {hhmm(first_above)}, below 4.0 at {hhmm(first_below)}; "
      f"11:30 reading {at1130}; buzzer at {', '.join(buzz)}; peak {max(c for _, c in R)}")
