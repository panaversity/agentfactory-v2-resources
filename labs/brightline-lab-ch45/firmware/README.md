# The cold-room board's firmware (Lab 45)

Three images of the cold-room board's firmware, as the simulated board (`device/cold-board`) runs them. An image is a
JSON file standing in for a compiled binary: its version, its size, the memory it leaves free, its libraries and the
one line of its code this lab is about, how it reads the temperature. `device/cold-board/src/image.rs` is how the board
"runs" it.

| Image | What it is |
| --- | --- |
| `cold-room-1.3.2.json` | The version every cold-room board runs on Thursday morning |
| `cold-room-1.3.1.json` | The version before it. A board must refuse it: an older version is how an attacker brings back a known bug |
| `cold-room-1.4.0.json` | The new version, staged at 18:00. Its change: the temperature library, thermo, from 2.4.1 to 3.0.0 |

**No image here is signed, and there is no key in this folder.** A signature is made with a release key, and the
release key never enters the lab folder, a chat or a log (45.3). `scripts/sign.mjs` makes a key pair in a folder you
name outside the lab folder, and signs an image with it; the kit makes its own test and production keys in a temporary
folder each time it runs, and deletes nothing you made.

## The thermo library's release notes

The board reads its temperature sensor through the thermo library. Its maker's notes, in part:

> **thermo 3.0.0.** Reads are 40 % faster. **Breaking:** `read()` now returns the sensor's native unit, which for the
> TS-100 family is degrees Fahrenheit. Call `read().celsius()` for degrees Celsius.
>
> **thermo 2.4.1.** Fixes a rare timeout on a cold start. `read()` returns degrees Celsius.

## 1.4.0's change

```diff
- libraries: thermo 2.4.1
+ libraries: thermo 3.0.0
  fn read_temperature(sensor: &Sensor) -> f64 {
      thermo::read(&sensor)
  }
```
