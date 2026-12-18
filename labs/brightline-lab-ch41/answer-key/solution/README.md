# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it):

```bash
cp -r answer-key/solution/device answer-key/solution/NOTES.md .
```

Then run `npm test` (or `npm run kit41` for the device alone), `cargo test` in `device/`, and `npm run board` to watch the reference day. The reference passes 138 tests: the 132 from Labs 32 to 40 and 6 new ones, Task 6's included because `NOTES.md` here records a Task 6 decision. `cargo test` in `device/` runs the kit's 14 Rust tests and the library's own 10.

It is one way to build the cold room, not the only way:

- `device/cold-room.yaml`: the limits, written once, with where each comes from.
- `device/rules/`: the limits loader (`limits.rs`), the five rules as one pure function `step(limits, state, event)` (`step.rs`), and `Device`, which keeps the stop latch through the `LatchStore` trait (`device.rs`). No file, clock, network or printing: the board passes in the file's text and every event with its time.
- `device/laptop-board/`: reads the fixture, runs a simulated clock (each second: that second's events in file order, then one `Tick`), logs every reading, action, refusal and fault, and keeps the latch in a file (`latch.rs`). It holds no threshold, has no network code, and will not run without `--no-network`.
- `device/Cargo.lock`: the crate versions the reference was tested with.

`NOTES.md` here is one learner's answers, for comparison.
