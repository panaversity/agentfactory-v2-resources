//! The line's link node: where the twin's commands arrive, and where the line's report to the twin is made.
//! It wires the conveyor and the arm to the bus, checks each command on the device, and keeps the state that must
//! survive a power loss (the stop latch, the counts and, Lab 44 Task 5, every command id it has seen) in a store.
//! It holds no wall clock: every time is the device's own (`Millis`), from the board.
use crate::arm::{self, Arm};
use crate::bus::Bus;
use crate::conveyor::{self, Conveyor};
use crate::limits::LineLimits;
use crate::{DevReport, DevState};
use rules::clock::{self, Millis};
use serde::{Deserialize, Serialize};

/// How many command ids the line remembers, newest last. A command lives about a minute, so an id older than these
/// has expired long before it could come round again, and the expiry check refuses it.
pub const SEEN_KEEP: usize = 64;

/// What must survive a restart. The board keeps it in a file; a chip keeps it in its own flash.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Saved {
    /// The devices whose stop is latched.
    #[serde(default)]
    pub latched: Vec<String>,
    #[serde(default)]
    pub order_blocks: u32,
    #[serde(default)]
    pub placed: u32,
    #[serde(default)]
    pub dropped: u32,
    #[serde(default)]
    pub belt: u32,
    #[serde(default)]
    pub in_position: bool,
    #[serde(default)]
    pub to_load: u32,
    /// The line was running, checking or faulted when this was saved: it comes back faulted, and needs a start.
    #[serde(default)]
    pub running: bool,
    /// Task 5: every command id the line has seen, kept across a restart, so a replay is refused here too.
    #[serde(default)]
    pub seen: Vec<String>,
}

pub trait LineStore {
    fn load(&mut self) -> Result<Saved, String>;
    fn save(&mut self, saved: &Saved) -> Result<(), String>;
}

/// What arrives at the line from outside: from the twin (an order, a command), or from the world (a sensor, a button).
#[derive(Clone, Debug, PartialEq)]
pub enum Input {
    Order { blocks: u32 },
    /// A command from the twin. `deadline` is its expiry on the device's clock; the board works it out from the
    /// command's `expires_at` and the time it arrived.
    Command { id: String, value: String, deadline: Millis },
    ArmSensor { stuck: bool },
    /// A stop button: on a device ("conveyor-1", "arm-1") or the line's own ("line").
    Button { device: String, by: String },
    /// A named person resets the stop on site.
    Reset { by: String },
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Report {
    pub conveyor: DevReport,
    pub arm: DevReport,
    pub stop: &'static str,
    pub order_blocks: u32,
    pub blocks_placed: u32,
    pub cartons_done: u32,
    pub per_carton: u32,
    pub blocks_before_arm: u32,
    pub dropped: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Out {
    Report(Report),
    Accepted { id: String },
    Refused { id: String, reason: String },
    Fault { device: &'static str, why: String },
    Halted { device: &'static str, why: String },
    Stopped { device: &'static str },
    Dropped { total: u32 },
    Done,
    Reset { by: String },
    StoreFailed { why: String },
}

pub struct Line<S: LineStore> {
    pub conveyor: Conveyor,
    pub arm: Arm,
    bus: Bus,
    order_blocks: u32,
    checking_until: Option<Millis>,
    seen: Vec<String>,
    last_report: Option<Report>,
    last_saved: Option<Saved>,
    limits: LineLimits,
    store: S,
}

impl<S: LineStore> Line<S> {
    /// Power on. The saved state comes back: a latched stop stays latched, and a line that was running when the
    /// power went comes back faulted, so it starts again only through a start the gate has passed.
    pub fn boot(limits: LineLimits, mut store: S, now: Millis) -> (Line<S>, Vec<Out>) {
        let mut out = Vec::new();
        let saved = match store.load() {
            Ok(s) => s,
            Err(e) => {
                out.push(Out::StoreFailed { why: format!("could not read the saved state ({e}): starting stopped") });
                Saved { latched: vec!["conveyor-1".into(), "arm-1".into()], ..Saved::default() }
            }
        };
        let mut conveyor = Conveyor::new(limits.conveyor.clone());
        let mut arm = Arm::new(limits.arm.clone(), now);
        conveyor.belt = saved.belt;
        conveyor.in_position = saved.in_position;
        conveyor.to_load = saved.to_load;
        conveyor.dropped = saved.dropped;
        arm.placed = saved.placed;
        for (name, latched, state, why) in [("conveyor-1", &mut conveyor.latched, &mut conveyor.state, &mut conveyor.why), ("arm-1", &mut arm.latched, &mut arm.state, &mut arm.why)] {
            if saved.latched.iter().any(|d| d == name) {
                *latched = true;
                *state = DevState::Stopped;
                *why = Some("the stop was latched before the restart".into());
            } else if saved.running {
                *state = DevState::Faulted;
                *why = Some("restarted after a power loss; the line needs a start".into());
            }
        }
        let mut line = Line { conveyor, arm, bus: Bus::default(), order_blocks: saved.order_blocks, checking_until: None, seen: saved.seen.clone(),
            last_report: None, last_saved: Some(saved), limits, store };
        line.wire();
        line.after(&mut out);
        (line, out)
    }

    /// Something is moving, so the board must step the clock finely.
    pub fn busy(&self) -> bool {
        self.checking_until.is_some() || self.conveyor.state == DevState::Running || self.arm.state == DevState::Running
    }

    pub fn input(&mut self, now: Millis, input: Input) -> Vec<Out> {
        let mut out = Vec::new();
        match input {
            Input::Order { blocks } => {
                if self.busy() || self.conveyor.blocks_left() > 0 {
                    out.push(Out::Refused { id: "order".into(), reason: "an order is still on the line".into() });
                } else {
                    self.order_blocks = blocks;
                    self.conveyor.load(blocks);
                    self.arm.placed = 0;
                }
            }
            Input::Command { id, value, deadline } => self.command(now, id, value, deadline, &mut out),
            Input::ArmSensor { stuck } => self.arm.sensor(now, stuck),
            Input::Button { device, by: _ } => {
                // Interlock: any stop on the line closes the line's stop circuit, and every device reads it.
                let _ = device;
                self.bus.stop = true;
            }
            Input::Reset { by } if by.trim().is_empty() => {
                // As the cold room's reset: only a named person, on site, clears the stop.
                out.push(Out::Refused { id: "reset".into(), reason: "the line's stop: only a named person, on site, can reset it".into() });
            }
            Input::Reset { by } => {
                let by = by.trim().to_string();
                self.bus.stop = false;
                for (latched, state, why) in [(&mut self.conveyor.latched, &mut self.conveyor.state, &mut self.conveyor.why), (&mut self.arm.latched, &mut self.arm.state, &mut self.arm.why)] {
                    if *latched {
                        *latched = false;
                        *state = DevState::Idle;
                        *why = Some(format!("stop reset on site by {by}"));
                    }
                }
                out.push(Out::Reset { by });
            }
        }
        self.tick_into(now, &mut out);
        out
    }

    pub fn tick(&mut self, now: Millis) -> Vec<Out> {
        let mut out = Vec::new();
        self.tick_into(now, &mut out);
        out
    }

    /// The device's own checks on a command, in order. Every one is here, whatever the gate and the twin decided.
    fn command(&mut self, now: Millis, id: String, value: String, deadline: Millis, out: &mut Vec<Out>) {
        let refuse = |out: &mut Vec<Out>, reason: String| out.push(Out::Refused { id: id.clone(), reason });
        if self.seen.contains(&id) {
            return refuse(out, format!("command {id} was seen before: an id is used once"));
        }
        self.seen.push(id.clone()); // seen, whether or not it passes: a replay of a refused command is refused too
        if self.seen.len() > SEEN_KEEP {
            self.seen.drain(..self.seen.len() - SEEN_KEEP); // bounded: the store and the check stay small
        }
        if clock::reached(now, deadline) {
            return refuse(out, format!("command {id} has expired"));
        }
        if self.conveyor.latched || self.arm.latched || self.bus.stop {
            return refuse(out, "the line's stop is latched: a person resets it on site".into());
        }
        if value != "start" {
            return refuse(out, format!("the line takes only \"start\" from the twin, not {value:?}"));
        }
        if self.busy() {
            return refuse(out, "the line is already running".into());
        }
        if self.conveyor.blocks_left() == 0 {
            return refuse(out, "no blocks on the line to pack".into());
        }
        for (name, ready, why) in [("conveyor-1", self.conveyor.ready(), &self.conveyor.why), ("arm-1", self.arm.ready(), &self.arm.why)] {
            if !ready {
                return refuse(out, format!("{name} is not ready: {}", why.clone().unwrap_or_else(|| "no reason given".into())));
            }
        }
        self.conveyor.check();
        self.arm.check();
        self.checking_until = Some(clock::after(now, self.limits.conveyor.ready_check_ms));
        out.push(Out::Accepted { id });
    }

    /// The bus, as the devices left it.
    fn wire(&mut self) {
        self.bus.conveyor_running = self.conveyor.state == DevState::Running;
        self.bus.arm_faulted = self.arm.state == DevState::Faulted;
        self.bus.arm_running = self.arm.state == DevState::Running;
        self.bus.block_in_position = self.conveyor.in_position;
    }

    fn tick_into(&mut self, now: Millis, out: &mut Vec<Out>) {
        if let Some(until) = self.checking_until {
            if !self.conveyor.ready() || !self.arm.ready() {
                // A device stopped being ready while the line checked: back to idle, with the reason.
                self.checking_until = None;
                self.conveyor.idle("a device was not ready when the line checked");
                self.arm.idle("a device was not ready when the line checked");
            } else if clock::reached(now, until) {
                self.checking_until = None;
                self.conveyor.run(now);
                self.arm.run(now);
            }
        }
        self.wire(); // the conveyor reads the arm as it is now: a start this step has set both running
        let mut c = Vec::new();
        self.conveyor.step(now, &self.bus, &mut c);
        self.wire();
        let mut a = Vec::new();
        if self.arm.step(now, &self.bus, &mut a) {
            self.conveyor.in_position = false;
            if self.conveyor.blocks_left() == 0 {
                self.conveyor.idle("the order is packed");
                c.push(conveyor::Did::Emptied);
            }
        }
        self.wire();
        for d in c {
            match d {
                conveyor::Did::Dropped => out.push(Out::Dropped { total: self.conveyor.dropped }),
                conveyor::Did::Halted(why) => out.push(Out::Halted { device: "conveyor-1", why }),
                conveyor::Did::Stopped => out.push(Out::Stopped { device: "conveyor-1" }),
                conveyor::Did::Emptied => {
                    self.arm.idle("the order is packed");
                    self.wire();
                    out.push(Out::Done);
                }
            }
        }
        for d in a {
            match d {
                arm::Did::Faulted(why) => out.push(Out::Fault { device: "arm-1", why }),
                arm::Did::Stopped => out.push(Out::Stopped { device: "arm-1" }),
                arm::Did::Placed => {}
            }
        }
        self.after(out);
    }

    pub fn report(&self) -> Report {
        let per = self.arm.per_carton();
        Report {
            conveyor: self.conveyor.report(),
            arm: self.arm.report(),
            stop: if self.conveyor.latched || self.arm.latched { "latched" } else { "clear" },
            order_blocks: self.order_blocks,
            blocks_placed: self.arm.placed,
            cartons_done: self.arm.placed / per,
            per_carton: per,
            blocks_before_arm: self.conveyor.belt + self.conveyor.in_position as u32,
            dropped: self.conveyor.dropped,
        }
    }

    /// Save what changed, and report to the twin when something it shows changed (not every block: every carton).
    fn after(&mut self, out: &mut Vec<Out>) {
        let mut latched = Vec::new();
        if self.conveyor.latched {
            latched.push("conveyor-1".to_string());
        }
        if self.arm.latched {
            latched.push("arm-1".to_string());
        }
        let saved = Saved {
            latched,
            order_blocks: self.order_blocks,
            placed: self.arm.placed,
            dropped: self.conveyor.dropped,
            belt: self.conveyor.belt,
            in_position: self.conveyor.in_position,
            to_load: self.conveyor.to_load,
            running: self.busy() || self.conveyor.state == DevState::Faulted || self.arm.state == DevState::Faulted,
            seen: self.seen.clone(),
        };
        if self.last_saved.as_ref() != Some(&saved) {
            if let Err(why) = self.store.save(&saved) {
                out.push(Out::StoreFailed { why });
            }
            self.last_saved = Some(saved);
        }
        let r = self.report();
        let shown = |r: &Report| (r.conveyor.clone(), r.arm.clone(), r.stop, r.order_blocks, r.cartons_done, r.dropped);
        if self.last_report.as_ref().map(shown) != Some(shown(&r)) {
            self.last_report = Some(r.clone());
            out.push(Out::Report(r));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::limits::{ArmLimits, ConveyorLimits};

    struct Memory;
    impl LineStore for Memory {
        fn load(&mut self) -> Result<Saved, String> { Ok(Saved::default()) }
        fn save(&mut self, _: &Saved) -> Result<(), String> { Ok(()) }
    }
    fn line() -> Line<Memory> {
        let limits = LineLimits {
            conveyor: ConveyorLimits { index_every_ms: 1000, blocks_before_arm: 4, ready_check_ms: 500 },
            arm: ArmLimits { sensor_stuck_after_ms: 60_000, blocks_per_carton: 10 },
        };
        Line::boot(limits, Memory, 0).0
    }

    #[test]
    fn a_reset_needs_a_named_person_and_the_seen_ids_stay_bounded() {
        let mut l = line();
        l.input(0, Input::Button { device: "line".into(), by: "kamran".into() });
        assert_eq!(l.report().stop, "latched");
        for by in ["", "   "] {
            let out = l.input(1, Input::Reset { by: by.into() });
            assert!(out.iter().any(|o| matches!(o, Out::Refused { id, .. } if id == "reset")), "a blank name is refused");
            assert_eq!(l.report().stop, "latched", "and the stop stays latched");
        }
        let out = l.input(2, Input::Reset { by: "kamran".into() });
        assert!(out.contains(&Out::Reset { by: "kamran".into() }));
        assert_eq!(l.report().stop, "clear");

        for n in 0..(SEEN_KEEP + 36) {
            l.input(3, Input::Command { id: format!("c{n}"), value: "start".into(), deadline: 0 });
        }
        assert_eq!(l.seen.len(), SEEN_KEEP, "only the newest ids are kept");
        let newest = format!("c{}", SEEN_KEEP + 35);
        let out = l.input(4, Input::Command { id: newest.clone(), value: "start".into(), deadline: 60_000 });
        assert!(out.iter().any(|o| matches!(o, Out::Refused { reason, .. } if reason.contains("seen before"))), "a recent id is still refused");
    }
}
