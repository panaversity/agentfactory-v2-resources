//! The arm's firmware: a two-servo arm that takes the block in position and puts it in a carton. It stops itself when
//! its position sensor stops changing while it moves (its own rule), and keeps the interlocks it was given (Task 1).
use crate::bus::Bus;
use crate::limits::ArmLimits;
use crate::{DevReport, DevState};
use rules::clock::{self, Millis};

#[derive(Clone, Debug)]
pub struct Arm {
    pub state: DevState,
    pub why: Option<String>,
    pub latched: bool,
    pub placed: u32,
    sensor_stuck: bool,
    sensor_changed_at: Millis,
    limits: ArmLimits,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Did {
    Placed,
    Faulted(String),
    Stopped,
}

impl Arm {
    pub fn new(limits: ArmLimits, now: Millis) -> Arm {
        Arm { state: DevState::Idle, why: None, latched: false, placed: 0, sensor_stuck: false, sensor_changed_at: now, limits }
    }

    /// Ready: no stop latched, and its position sensor reading normally. A fault whose cause has cleared is ready:
    /// the line still waits for a person to approve the start (the gate asks for it).
    pub fn ready(&self) -> bool {
        !self.latched && !self.sensor_stuck
    }

    pub fn report(&self) -> DevReport {
        DevReport { state: self.state, ready: self.ready(), why: self.why.clone() }
    }

    pub fn per_carton(&self) -> u32 {
        self.limits.blocks_per_carton
    }

    /// The position sensor stuck (stopped changing) or reads normally again.
    pub fn sensor(&mut self, now: Millis, stuck: bool) {
        if stuck && !self.sensor_stuck {
            self.sensor_changed_at = now;
        }
        if !stuck && self.sensor_stuck && self.state == DevState::Faulted {
            self.why = Some("position sensor reads normally again; the line needs a start".into());
        }
        self.sensor_stuck = stuck;
    }

    pub fn run(&mut self, now: Millis) {
        self.state = DevState::Running;
        self.why = None;
        self.sensor_changed_at = now;
    }

    pub fn check(&mut self) {
        self.state = DevState::Checking;
        self.why = Some("checking that every device is ready".into());
    }

    pub fn idle(&mut self, why: &str) {
        self.state = DevState::Idle;
        self.why = Some(why.into());
    }

    /// One step. Returns true if it took the block in position.
    pub fn step(&mut self, now: Millis, bus: &Bus, did: &mut Vec<Did>) -> bool {
        // Interlock: the line's stop circuit stops the arm too, and latches.
        if bus.stop && self.state != DevState::Stopped {
            self.state = DevState::Stopped;
            self.latched = true;
            self.why = Some("the line's stop".into());
            did.push(Did::Stopped);
            return false;
        }
        if !self.sensor_stuck {
            self.sensor_changed_at = now; // a moving arm's sensor changes all the time
        }
        if self.state != DevState::Running {
            return false;
        }
        let quiet = clock::since(now, self.sensor_changed_at);
        if quiet >= self.limits.sensor_stuck_after_ms as Millis {
            let why = format!("position sensor did not change for {} ms", self.limits.sensor_stuck_after_ms);
            self.state = DevState::Faulted;
            self.why = Some(why.clone());
            did.push(Did::Faulted(why));
            return false;
        }
        // Interlock: the arm places only while the conveyor runs and a block is in position.
        if bus.block_in_position && bus.conveyor_running {
            self.placed += 1;
            did.push(Did::Placed);
            return true;
        }
        false
    }
}
