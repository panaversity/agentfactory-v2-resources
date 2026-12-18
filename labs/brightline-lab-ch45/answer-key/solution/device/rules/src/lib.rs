//! The cold room's rules (Lab 41). Hardware-free: no file, no clock, no network and no printing.
//! The board passes in the limits file's text and every event, with its time; the rules return the new state and actions.
//!
//! - `limits`: the limits file, loaded and checked (Task 1)
//! - `state` and `step`: the five rules of 41.4 as one pure function (Tasks 2 and 3)
//! - `device`: the latch kept through a `LatchStore`, so a restart keeps the stop (Task 3)
//! - `reference`: Lab 42, Task 4: the same limits read from the reference file, device/cold-room.reference.yaml
//! - `resume`: Lab 43, Task 5: the resume list, and the check of a signed resume against it
//! - `clock`: Lab 44: the device's millisecond clock, which the line's devices (device/line-sim) count time with
//! - `self_test`: Lab 45: the library's own check of itself, which a new firmware version runs before it marks itself good

pub mod clock;
mod device;
mod limits;
mod reference;
mod resume;
mod selftest;
mod step;

pub use device::{Device, LatchStore};
pub use resume::ResumeList;
pub use selftest::self_test;
pub use limits::{CompressorLimits, DoorAlarm, Limits, Outputs, Range, Readings, Setting, StockAtRisk};
pub use step::{Action, Event, Output, Part, State, step};
