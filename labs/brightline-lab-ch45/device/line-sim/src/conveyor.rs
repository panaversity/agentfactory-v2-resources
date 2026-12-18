//! The conveyor's firmware. It moves one block into position at the arm every `index_every_ms`, and a block the arm
//! hasn't taken by the next move goes off the end, on the floor. Its interlocks are its own (Task 1): it reads the
//! bus, never the twin.
use crate::bus::Bus;
use crate::limits::ConveyorLimits;
use crate::{DevReport, DevState};
use rules::clock::{self, Millis};

#[derive(Clone, Debug)]
pub struct Conveyor {
    pub state: DevState,
    pub why: Option<String>,
    pub latched: bool,
    /// Blocks on the belt before the arm, not counting the one in position.
    pub belt: u32,
    pub in_position: bool,
    /// Blocks of the order still to be put on the belt.
    pub to_load: u32,
    pub dropped: u32,
    next_move: Option<Millis>,
    limits: ConveyorLimits,
}

/// What the conveyor did this step, for the line's log.
#[derive(Clone, Debug, PartialEq)]
pub enum Did {
    Dropped,
    Halted(String),
    Stopped,
    Emptied,
}

impl Conveyor {
    pub fn new(limits: ConveyorLimits) -> Conveyor {
        Conveyor { state: DevState::Idle, why: None, latched: false, belt: 0, in_position: false, to_load: 0, dropped: 0, next_move: None, limits }
    }

    /// Ready: no stop latched. The conveyor has no fault of its own: halted on an interlock, or faulted after a power
    /// loss (it needs a start), it is ready to be checked again.
    pub fn ready(&self) -> bool {
        !self.latched
    }

    pub fn report(&self) -> DevReport {
        DevReport { state: self.state, ready: self.ready(), why: self.why.clone() }
    }

    pub fn load(&mut self, blocks: u32) {
        self.belt = blocks.min(self.limits.blocks_before_arm);
        self.to_load = blocks - self.belt;
        self.in_position = false;
        self.dropped = 0;
    }

    pub fn blocks_left(&self) -> u32 {
        self.belt + self.to_load + self.in_position as u32
    }

    pub fn run(&mut self, now: Millis) {
        self.state = DevState::Running;
        self.why = None;
        self.next_move = Some(clock::after(now, self.limits.index_every_ms));
    }

    pub fn check(&mut self) {
        self.state = DevState::Checking;
        self.why = Some("checking that every device is ready".into());
    }

    pub fn idle(&mut self, why: &str) {
        self.state = DevState::Idle;
        self.why = Some(why.into());
        self.next_move = None;
    }

    /// One step of the conveyor's own rules, at `now`, with the bus as the other devices left it.
    pub fn step(&mut self, now: Millis, bus: &Bus, did: &mut Vec<Did>) {
        // Interlock: the line's stop circuit stops the conveyor, whichever button closed it, and latches.
        if bus.stop && self.state != DevState::Stopped {
            self.state = DevState::Stopped;
            self.latched = true;
            self.why = Some("the line's stop".into());
            self.next_move = None;
            did.push(Did::Stopped);
            return;
        }
        if self.state != DevState::Running {
            return;
        }
        // Interlock: the conveyor stops when the arm faults, or stops running for any other reason, so no block goes
        // past an arm that isn't taking it, onto the floor.
        if bus.arm_faulted || !bus.arm_running {
            let why = if bus.arm_faulted { "arm-1 faulted" } else { "arm-1 is not running" };
            self.state = DevState::Halted;
            self.why = Some(why.into());
            self.next_move = None;
            did.push(Did::Halted(why.into()));
            return;
        }
        let Some(next) = self.next_move else { return };
        if !clock::reached(now, next) {
            return;
        }
        self.next_move = Some(clock::after(next, self.limits.index_every_ms));
        if self.in_position {
            // Nobody took it: it goes off the end.
            self.in_position = false;
            self.dropped += 1;
            did.push(Did::Dropped);
        }
        if self.belt > 0 {
            self.belt -= 1;
            self.in_position = true;
            if self.to_load > 0 {
                self.to_load -= 1;
                self.belt += 1;
            }
        }
        if self.blocks_left() == 0 {
            self.idle("the order is packed");
            did.push(Did::Emptied);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_conveyor_halts_when_the_arm_is_not_running() {
        let mut c = Conveyor::new(ConveyorLimits { index_every_ms: 1000, blocks_before_arm: 4, ready_check_ms: 500 });
        c.load(4);
        c.run(0);
        let mut did = Vec::new();
        // The arm hasn't faulted, but it isn't running either: no block may move towards it.
        c.step(1000, &Bus { arm_running: false, ..Bus::default() }, &mut did);
        assert_eq!(c.state, DevState::Halted);
        assert_eq!(did, vec![Did::Halted("arm-1 is not running".into())]);
        assert_eq!((c.belt, c.in_position, c.dropped), (4, false, 0), "nothing moved");
    }
}
