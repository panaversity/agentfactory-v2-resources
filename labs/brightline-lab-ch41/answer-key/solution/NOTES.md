# Lab 41 notes

One learner's answers, for comparison. Yours are yours: the keys say what to check, not what to write.

## Task 0

Rust 1.85 or newer (rustc reports its version). `npm run kit41`: the Task 1 to 5 tests fail because `device/rules` and `device/laptop-board` don't exist yet; Task 6 is skipped. Task 1 builds the crate and `cold-room.yaml`, Task 2 the rules, Task 3 the latch, Task 4 the board, Task 5 runs the day.

## Task 1: decided before the request

| Limit | Value | Comes from |
| --- | --- | --- |
| Target range | 2.0 to 5.0 °C | Food-safety rule (chilled dairy) |
| Compressor at full | above 5.0 °C, until below 4.0 °C | Equipment (the gap is the hysteresis) |
| No "off" | above 5.0 °C | Equipment |
| Door alarm | after 2 minutes, then every 2 minutes, at most 10 seconds of sound | Lahore Foods' policy |
| Stock at risk | above 8.0 °C for 30 minutes in a row | Food-safety rule |
| Readings | every 60 s; stale after 180 s; outside -30 to 50 °C is impossible | Equipment (the sensor) |
| Safe state on a fault | compressor on, fan on, buzzer off | Equipment: keep cooling |
| Stop state | fan and buzzer off, compressor cooling | Lahore Foods' policy |

## Task 2: predicted first

At 4.6 °C with the compressor off, then 4.7 °C: it stays off. At 4.6 °C with it at full: it stays at full. Both are inside the gap.

## Task 3

If the save fails, the device stays stopped (the latch is set in memory) and reports a fault, so a person knows a restart may not remember the stop.

## Task 5: predicted first

Buzzer: 11:07, 11:09 and 11:11, three times; the door shuts at 11:13, before a fourth. Compressor to full at 11:20, released at 12:05. The log agreed.

## Task 6: the night setback

Claude listed the conflicts before changing anything: above 5.0 °C the compressor runs at full, so the room can never settle at 6.0 °C, and 6.0 °C is outside the 2.0 to 5.0 °C range, which is a food-safety rule. Decision: refused as asked. The range is Lahore Foods' food-safety rule, so only its quality lead, Sana Iqbal, could agree to change it, and then the run-at-full and no-off limits would have to change with it. `cold-room.yaml` is unchanged.
