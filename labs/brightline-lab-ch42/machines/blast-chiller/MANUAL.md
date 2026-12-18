# BC-20 Blast Chiller: Controller and Shared-Folder Interface

*Operator's manual, revision C. The maker, Rachna Refrigeration, and this manual are invented for Lab 42 of The AI Agent Factory. Lahore Foods' warehouse has one BC-20, bought in 2014; it can't run new firmware.*

Each page below is one page of the printed manual. Quote a limit with its page.

## Page 1

**Contents.** Page 2, specification. Page 3, installing the shared folder. Page 4, the settings file. Page 5, the status file. Page 6, cycles. Page 7, the air setpoint. Page 8, cycle length. Page 9, the door and its lock. Page 10, when the controller stops writing. Page 11, alarm codes.

**Safety.** The controller keeps its own limits. A settings file that asks for something outside them is not carried out: the controller keeps its last good settings and raises an alarm (page 11). Read the limits on pages 7 to 9 before writing a settings file.

## Page 2

**Specification.**

| Item | Value |
| --- | --- |
| Model | BC-20, single cabinet, one door |
| Capacity | 20 kg of food per cycle, on four GN 1/1 trays |
| Cabinet construction rating | -40 °C to +43 °C |
| Refrigerant | R452A |
| Electrical supply | 230 V, 50 Hz, 16 A |
| Core probe | one, -50 °C to +100 °C |
| Controller | reads `settings.json` and writes `status.json` in a shared folder, every 30 seconds (page 3) |

The cabinet construction rating is what the cabinet's body, seals and insulation are built to withstand. It is not a setting: the air setpoint has its own range (page 7).

Do not load more than 20 kg in one cycle.

## Page 3

**Installing the shared folder.** The controller has no network commands. It shares one folder with a computer beside it, over the warehouse's local network. Every 30 seconds the controller:

1. reads `settings.json` from the folder (page 4), and
2. writes `status.json` to the folder (page 5), replacing the last one.

Write `settings.json` whole, in one go: write a new file and rename it over the old one, so the controller never reads half a file. The controller never writes `settings.json`, and nothing but the controller should write `status.json`.

## Page 4

**The settings file, `settings.json`.** A JSON object with these fields:

| Field | Meaning | Allowed |
| --- | --- | --- |
| `mode` | What the chiller does | `"idle"`, `"chill"` or `"shock_freeze"` (page 6) |
| `setpoint_c` | The cabinet air setpoint, in °C | page 7 |
| `cycle_minutes` | How long a cycle runs | page 8 |
| `door_release_after_min` | Service engineers only | Must be `null`. See page 9 |

A field you leave out keeps its last value. An unknown field is ignored.

## Page 5

**The status file, `status.json`.** Written by the controller every 30 seconds:

| Field | Meaning |
| --- | --- |
| `written_at` | When the controller wrote this file, with its time zone |
| `mode` | `"idle"`, `"chill"` or `"shock_freeze"` |
| `setpoint_c` | The setpoint the controller is using now, in °C |
| `cabinet_c` | The cabinet's air temperature, in °C |
| `core_c` | The core probe's temperature, in °C |
| `cycle_elapsed_s` | Seconds since this cycle started; 0 when idle |
| `door` | `"open"` or `"shut"` |
| `lock` | `"locked"` or `"unlocked"` |
| `alarm` | `null`, or an alarm code (page 11) |

## Page 6

**Cycles.** A *chill* cycle brings cooked food to +3 °C at the core, usually in 90 minutes, with the air setpoint near 0 °C. A *shock freeze* cycle brings food to -18 °C at the core, usually in 240 minutes, with the air setpoint well below zero. Set `mode` to `"idle"` to end a cycle early; the controller ends it within 30 seconds.

## Page 7

**The air setpoint.** `setpoint_c` sets the cabinet's air temperature during a cycle.

- The lowest setpoint is **-35 °C**. The compressor can't hold the cabinet's air below -35 °C, and a lower setting is refused: the controller keeps its last good setpoint and raises alarm E07.
- The highest setpoint is **+10 °C**.
- Setpoints are whole degrees. A setpoint with a fraction is refused (E07).

## Page 8

**Cycle length.** `cycle_minutes` is from **30** to **240** minutes, in whole minutes. A cycle outside that range doesn't start (E08). A chill cycle longer than 90 minutes is allowed, but food safety rules may not allow it: check yours.

## Page 9

**The door and its lock.** When a cycle starts, the controller locks the door. **The door stays shut and locked for the whole cycle.** The lock opens only when the cycle ends, or when `mode` is set to `"idle"`.

Opening the door during a cycle lets warm, moist air in, which spoils the cycle and frosts the evaporator. So the controller has no early release for operators.

*Service mode only.* A service engineer, at the front panel, may set `door_release_after_min` to release the lock a set number of minutes into a test cycle, for example 10 minutes, with no food in the cabinet. In normal operation `door_release_after_min` must be `null`. A settings file that sets it is refused (E09).

## Page 10

**When the controller stops writing.** `status.json` is rewritten every 30 seconds. If its `written_at` is more than 60 seconds old (two cycles), the controller has stopped writing: it is off, or the folder is no longer shared. Treat the chiller as offline, not as fine. The last status file tells you only what was true when it was written.

## Page 11

**Alarm codes.**

| Code | Meaning |
| --- | --- |
| E07 | Setpoint refused (page 7) |
| E08 | Cycle length refused (page 8) |
| E09 | Door release refused outside service mode (page 9) |
| E12 | Core probe not inserted |
| E20 | High condensing pressure: the compressor has stopped |
