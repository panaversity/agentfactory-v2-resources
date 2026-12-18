//! Lab 44: the packing line's firmware, hardware-free like device/rules: no file, no network and no wall clock.
//! The simulator (main.rs) is the board: it passes in each event with the device's time, and carries out what comes
//! back. Every time is a `rules::clock::Millis`, and every sum or comparison of two times goes through rules::clock.
//!
//! - `bus`: the wires between the devices, which the simulator stands in for
//! - `conveyor`, `arm`: each device's own rules (Task 1 adds the interlocks between them)
//! - `line`: the line's link node: the commands that arrive from the twin, checked on the device, and the report
//!   it sends back
//! - `limits`: the devices' limits, written in for now (Task 1 moves them to each device's reference file)
pub mod arm;
pub mod bus;
pub mod conveyor;
pub mod limits;
pub mod line;

pub use limits::{ArmLimits, ConveyorLimits, LineLimits};
pub use line::{Input, Line, LineStore, Out, Report, Saved};

use serde::{Deserialize, Serialize};

/// What a device reports it is doing. The twin works out the line's state from these (twin/src/line.ts).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DevState {
    Idle,
    Checking,
    Running,
    /// Stopped by an interlock, through no fault of its own.
    Halted,
    /// Stopped itself on a fault, or came back from a power loss while running.
    Faulted,
    /// A stop button was pressed. Latched until a person resets it on site.
    Stopped,
}

/// One device's part of the line's report.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct DevReport {
    pub state: DevState,
    pub ready: bool,
    pub why: Option<String>,
}
