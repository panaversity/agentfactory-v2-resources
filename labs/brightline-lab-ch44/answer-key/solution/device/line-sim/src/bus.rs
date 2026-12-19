//! The line's bus: the wires between the conveyor and the arm, as the simulator stands them in. Each device writes
//! its own signals once a step and reads the other's. Nothing on the bus goes through the twin or the worker, so a
//! signal on it still arrives when the link to the twin is down (44.1: interlocks live on the devices).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Bus {
    /// The line's stop circuit. Any stop button on the line closes it.
    pub stop: bool,
    /// The conveyor is running.
    pub conveyor_running: bool,
    /// The arm has stopped itself on a fault.
    pub arm_faulted: bool,
    /// The arm is running. The conveyor runs only while it does.
    pub arm_running: bool,
    /// A block is in position at the arm.
    pub block_in_position: bool,
}
