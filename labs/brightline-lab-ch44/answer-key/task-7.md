# Lab 44, Task 7 (extension): answer key

**How this key is used.** Read it only after you have run Task 7 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** With a 32-bit millisecond clock started 5 s before the wrap and the library's plain arithmetic, the kit's four clock tests fail with an overflow in `after`, and the line's firmware panics five seconds in, when the clock wraps. The fix is in `device/rules/src/clock.rs`: wrapping sums and differences, and a deadline is reached when it is less than half the counter behind now. Then every test passes on both clocks with the same names, and the whole shift on the 32-bit clock logs exactly what the 64-bit one does. Nothing in `device/line-sim/` changes.
**Checks.**
1. The fix is in `device/rules`, not the board layer.
**Never a deduction.** Finding no failing test, if the library already used wrapping arithmetic and the test proves it.
