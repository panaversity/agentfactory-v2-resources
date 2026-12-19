//! The line's limits. In the download they are written into the firmware, below. Task 1 gives each device its own
//! reference file (device/line-sim/conveyor.reference.yaml and arm.reference.yaml, in the shape of 42.5's) and
//! reads them from there, so the firmware holds no number of its own.

#[derive(Clone, Debug, PartialEq)]
pub struct ConveyorLimits {
    /// One block moves into position at the arm every this many milliseconds while the conveyor runs.
    pub index_every_ms: u32,
    /// How many blocks the belt holds before the arm.
    pub blocks_before_arm: u32,
    /// How long a start spends checking that every device is ready before the line runs.
    pub ready_check_ms: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ArmLimits {
    /// The arm stops itself when its position sensor hasn't changed for this long while it runs.
    pub sensor_stuck_after_ms: u32,
    /// Blocks in one carton.
    pub blocks_per_carton: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct LineLimits {
    pub conveyor: ConveyorLimits,
    pub arm: ArmLimits,
}

impl LineLimits {
    /// The numbers the line's maker set. Task 1 moves them into the reference files.
    pub fn built_in() -> LineLimits {
        LineLimits {
            conveyor: ConveyorLimits { index_every_ms: 6400, blocks_before_arm: 4, ready_check_ms: 5000 },
            arm: ArmLimits { sensor_stuck_after_ms: 500, blocks_per_carton: 12 },
        }
    }
}
