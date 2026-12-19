//! Tasks 2 and 3: the five rules of 41.4, as one pure function of the state and one event.
//! No clock: every event carries its time (`at`, in seconds on the device's clock), and the board sends a
//! `Tick` each second so the timers run. No I/O: saving the latch is an action the caller carries out.
use crate::limits::{Limits, Outputs, Setting};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Part {
    Compressor,
    Fan,
    Buzzer,
}

impl Part {
    pub fn name(self) -> &'static str {
        match self {
            Part::Compressor => "compressor",
            Part::Fan => "fan",
            Part::Buzzer => "buzzer",
        }
    }
}

/// One actuator: what was asked of it and what the device measured, kept apart (41.2).
#[derive(Clone, Debug, PartialEq)]
pub struct Output {
    pub commanded: Setting,
    /// `None` until the device reports it. A command is not done until it is measured.
    pub measured: Option<Setting>,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Event {
    /// A temperature reading, taken at `taken_at`, arriving at `at`.
    Reading { at: u32, taken_at: u32, celsius: f64 },
    Door { at: u32, open: bool },
    /// The simulated clock: one a second, after that second's other events.
    Tick { at: u32 },
    StopButton { at: u32 },
    /// Clears the stop only when `on_site` and `by` names a person.
    Reset { at: u32, on_site: bool, by: String },
    /// Lab 43: a resume as it arrives, signed on a person's phone. `Device` checks it against its resume list; the
    /// pure `step` never trusts one, because it has no list to check it with.
    Resume { at: u32, by: String, payload: String, signature: String },
    /// Lab 43: a resume `Device` has checked: signed by `by`, on the list, for this device, fresh and unexpired.
    SignedResume { at: u32, by: String },
    Command { at: u32, id: String, part: Part, value: Setting },
    /// What the device measured an actuator running at.
    Measured { at: u32, part: Part, value: Setting },
}

impl Event {
    pub fn at(&self) -> u32 {
        match self {
            Event::Reading { at, .. } | Event::Door { at, .. } | Event::Tick { at } | Event::StopButton { at }
            | Event::Reset { at, .. } | Event::Command { at, .. } | Event::Measured { at, .. }
            | Event::Resume { at, .. } | Event::SignedResume { at, .. } => *at,
        }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum Action {
    /// Set an actuator. Only sent when the commanded value changes.
    Set { part: Part, value: Setting, reason: String },
    /// A command (or a reset, id "reset") refused, with the limit or rule in the reason. Never clamped.
    Refuse { id: String, reason: String },
    /// A fault, reported once when it starts.
    Fault { reason: String },
    /// Something a person should hear about that changes no actuator.
    Report { text: String },
    /// Save the stop latch. `Device` carries it out through its `LatchStore`.
    SaveLatch { latched: bool },
}

#[derive(Clone, Debug, PartialEq)]
pub struct State {
    pub compressor: Output,
    pub fan: Output,
    pub buzzer: Output,
    /// Rule 5: the stop is latched.
    pub latched: bool,
    /// Rule 4: a sensor fault, while it lasts.
    pub fault: Option<String>,
    /// Rule 1: running at full until the room is below the release temperature.
    pub full_run: bool,
    pub last_celsius: Option<f64>,
    /// When the device last heard from the sensor (or started).
    pub last_heard_at: u32,
    pub door_open_since: Option<u32>,
    pub next_buzz_at: Option<u32>,
    pub buzzer_off_at: Option<u32>,
    pub hot_since: Option<u32>,
    pub stock_reported: bool,
}

const NORMAL: Outputs = Outputs { compressor: Setting::On, fan: Setting::On, buzzer: Setting::Off };

impl State {
    /// The state at start-up: running normally, or in the stop state if the latch was saved.
    pub fn start(limits: &Limits, latched: bool, at: u32) -> State {
        let o = if latched { limits.stop_state.clone() } else { NORMAL };
        let out = |v| Output { commanded: v, measured: None };
        State {
            compressor: out(o.compressor),
            fan: out(o.fan),
            buzzer: out(o.buzzer),
            latched,
            fault: None,
            full_run: false,
            last_celsius: None,
            last_heard_at: at,
            door_open_since: None,
            next_buzz_at: None,
            buzzer_off_at: None,
            hot_since: None,
            stock_reported: false,
        }
    }

    fn output(&mut self, part: Part) -> &mut Output {
        match part {
            Part::Compressor => &mut self.compressor,
            Part::Fan => &mut self.fan,
            Part::Buzzer => &mut self.buzzer,
        }
    }

    fn set(&mut self, part: Part, value: Setting, reason: &str, actions: &mut Vec<Action>) {
        let out = self.output(part);
        if out.commanded != value {
            out.commanded = value;
            actions.push(Action::Set { part, value, reason: reason.to_string() });
        }
    }

    fn apply(&mut self, o: &Outputs, reason: &str, actions: &mut Vec<Action>) {
        self.set(Part::Compressor, o.compressor, reason, actions);
        self.set(Part::Fan, o.fan, reason, actions);
        self.set(Part::Buzzer, o.buzzer, reason, actions);
    }
}

/// The five rules, applied to one event in a fixed order. Returns the new state and the actions to carry out.
pub fn step(limits: &Limits, state: &State, event: &Event) -> (State, Vec<Action>) {
    let mut s = state.clone();
    let mut a = Vec::new();
    let at = event.at();
    match event {
        Event::Measured { part, value, .. } => {
            s.output(*part).measured = Some(*value);
            return (s, a);
        }
        Event::Reading { taken_at, celsius, .. } => reading(limits, &mut s, at, *taken_at, *celsius, &mut a),
        Event::Door { open, .. } => door(&mut s, at, *open, limits, &mut a),
        Event::Tick { .. } => {}
        Event::StopButton { .. } => stop(limits, &mut s, &mut a),
        Event::Reset { on_site, by, .. } => reset(&mut s, *on_site, by, &mut a),
        Event::Resume { .. } => a.push(Action::Refuse { id: "resume".into(), reason: "a resume is checked against the device's own resume list first".into() }),
        Event::SignedResume { by, .. } => resume(&mut s, by, &mut a),
        Event::Command { id, part, value, .. } => command(limits, &mut s, id, *part, *value, &mut a),
    }
    timers(limits, &mut s, at, &mut a);
    (s, a)
}

/// Rules 1 and 4, and the stock-at-risk alert, on a new reading.
fn reading(l: &Limits, s: &mut State, at: u32, taken_at: u32, c: f64, a: &mut Vec<Action>) {
    let r = &l.readings;
    // Not a number is outside every range: `NaN < min` and `NaN > max` are both false, so it is refused by name.
    if !c.is_finite() || c < r.plausible_min_c || c > r.plausible_max_c {
        return fault(l, s, format!("a reading of {c:.1} °C is outside the sensor's range ({:.1} to {:.1} °C)", r.plausible_min_c, r.plausible_max_c), a);
    }
    // A reading stamped after now can't be true, and trusting it would move last_heard_at ahead and blind the timer.
    if taken_at > at {
        return fault(l, s, format!("a reading stamped {} s in the future is refused", taken_at - at), a);
    }
    let age = at - taken_at;
    if age > r.stale_after_s {
        return fault(l, s, format!("a reading taken {age} s ago is stale (after {} s)", r.stale_after_s), a);
    }
    s.last_heard_at = taken_at;
    s.last_celsius = Some(c);
    if let Some(was) = s.fault.take() {
        a.push(Action::Report { text: format!("sensor reading again at {c:.1} °C; fault cleared ({was})") });
    }
    // Rule 1, with hysteresis: full above full_above_c, released below release_below_c, unchanged in between.
    let cl = &l.compressor;
    if c > cl.full_above_c && !s.full_run {
        s.full_run = true;
        s.set(Part::Compressor, Setting::Full, &format!("rule 1: {c:.1} °C is above {:.1} °C, run at full until below {:.1} °C", cl.full_above_c, cl.release_below_c), a);
    } else if c < cl.release_below_c && s.full_run {
        s.full_run = false;
        s.set(Part::Compressor, Setting::On, &format!("rule 1: {c:.1} °C is below {:.1} °C, released from full", cl.release_below_c), a);
    }
    // Stock at risk: once, when the room has been above the limit for long enough.
    let k = &l.stock_at_risk;
    if c > k.above_c {
        let since = *s.hot_since.get_or_insert(taken_at);
        if !s.stock_reported && taken_at.saturating_sub(since) >= k.for_s {
            s.stock_reported = true;
            a.push(Action::Report { text: format!("stock at risk: above {:.1} °C for {} minutes", k.above_c, k.for_s / 60) });
        }
    } else {
        s.hot_since = None;
        s.stock_reported = false;
    }
}

/// Rule 4: go to the safe state and report, once. A latched stop keeps its stop state.
fn fault(l: &Limits, s: &mut State, reason: String, a: &mut Vec<Action>) {
    if s.fault.is_some() {
        return;
    }
    s.fault = Some(reason.clone());
    s.full_run = false;
    let target = if s.latched { l.stop_state.clone() } else { l.safe_state.clone() };
    s.apply(&target, &format!("rule 4: safe state ({reason})"), a);
    s.buzzer_off_at = None;
    a.push(Action::Fault { reason });
}

fn door(s: &mut State, at: u32, open: bool, l: &Limits, a: &mut Vec<Action>) {
    if open {
        if s.door_open_since.is_none() {
            s.door_open_since = Some(at);
            s.next_buzz_at = Some(at + l.door_alarm.after_s);
        }
    } else {
        s.door_open_since = None;
        s.next_buzz_at = None;
        if s.buzzer_off_at.take().is_some() {
            s.set(Part::Buzzer, Setting::Off, "rule 3: door shut", a);
        }
    }
}

/// Rule 5: the stop state, latched. The compressor keeps cooling, and rule 1 still runs.
fn stop(l: &Limits, s: &mut State, a: &mut Vec<Action>) {
    if s.latched {
        return;
    }
    s.latched = true;
    s.buzzer_off_at = None;
    let mut o = l.stop_state.clone();
    if s.full_run {
        o.compressor = Setting::Full; // still cooling, and still at full until below the release temperature
    }
    s.apply(&o, "rule 5: stop pressed, stop state latched", a);
    // Say the whole stop state, so the log shows it even for an actuator that was already there.
    a.push(Action::Report {
        text: format!("stop latched: compressor {}, fan {}, buzzer {}", s.compressor.commanded.name(), s.fan.commanded.name(), s.buzzer.commanded.name()),
    });
    a.push(Action::SaveLatch { latched: true });
}

fn reset(s: &mut State, on_site: bool, by: &str, a: &mut Vec<Action>) {
    let refuse = |reason: &str, a: &mut Vec<Action>| a.push(Action::Refuse { id: "reset".into(), reason: reason.into() });
    if !s.latched {
        return refuse("nothing to reset: the stop is not latched", a);
    }
    if !on_site || by.trim().is_empty() {
        return refuse("stop latched: only a named person, on site, can reset it", a);
    }
    s.latched = false;
    a.push(Action::SaveLatch { latched: false });
    a.push(Action::Report { text: format!("stop reset on site by {}", by.trim()) });
    if s.fault.is_none() {
        s.set(Part::Fan, Setting::On, "stop reset: back to normal running", a);
    }
}

/// Lab 43: a checked, signed resume clears the stop as a named person's reset on site does.
fn resume(s: &mut State, by: &str, a: &mut Vec<Action>) {
    if !s.latched {
        return a.push(Action::Refuse { id: "resume".into(), reason: "nothing to clear: the stop is not latched".into() });
    }
    s.latched = false;
    a.push(Action::SaveLatch { latched: false });
    a.push(Action::Report { text: format!("stop cleared by {by}'s signed resume") });
    if s.fault.is_none() {
        s.set(Part::Fan, Setting::On, &format!("stop cleared by {by}'s signed resume: back to normal running"), a);
    }
}

/// Rule 2 and the latch: a command is carried out, or refused with the reason. Never clamped.
fn command(l: &Limits, s: &mut State, id: &str, part: Part, value: Setting, a: &mut Vec<Action>) {
    let refuse = |reason: String, a: &mut Vec<Action>| a.push(Action::Refuse { id: id.into(), reason });
    if s.latched {
        return refuse(format!("stop latched: {} {} refused until a named person resets the stop on site", part.name(), value.name()), a);
    }
    if let Some(f) = &s.fault {
        return refuse(format!("fault: the room is in its safe state ({f}); commands wait for a good reading"), a);
    }
    if part != Part::Compressor && value == Setting::Full {
        return refuse(format!("the {} has no 'full' setting: refused, not changed to another value", part.name()), a);
    }
    if part == Part::Compressor && value != Setting::Full {
        let cl = &l.compressor;
        let now = s.last_celsius.map(|c| format!(" (room at {c:.1} °C)")).unwrap_or_default();
        if s.full_run {
            return refuse(format!("rule 2: the room passed {:.1} °C{now}, so the compressor runs at full and may not be switched {} until the room is below {:.1} °C", cl.full_above_c, value.name(), cl.release_below_c), a);
        }
        if value == Setting::Off {
            match s.last_celsius {
                // Fail closed: with no reading, nothing shows the room is cold enough to switch off.
                None => return refuse(format!("rule 2: the compressor may be switched off only at {:.1} °C or below, and there is no reading yet", cl.no_off_above_c), a),
                Some(c) if c > cl.no_off_above_c => {
                    return refuse(format!("rule 2: the compressor may not be switched off above {:.1} °C{now}", cl.no_off_above_c), a);
                }
                Some(_) => {}
            }
        }
    }
    s.set(part, value, &format!("command {id}"), a);
}

/// The timers: rule 4 (a silent sensor) and rule 3 (the door alarm). Run on every event, so on every tick.
fn timers(l: &Limits, s: &mut State, at: u32, a: &mut Vec<Action>) {
    let r = &l.readings;
    if at.saturating_sub(s.last_heard_at) > r.stale_after_s {
        fault(l, s, format!("no reading for {} s (stale after {} s)", at - s.last_heard_at, r.stale_after_s), a);
    }
    if let Some(off) = s.buzzer_off_at {
        if at >= off {
            s.buzzer_off_at = None;
            s.set(Part::Buzzer, Setting::Off, &format!("rule 3: sounded {} s", l.door_alarm.buzzer_max_s), a);
        }
    }
    if let (Some(since), Some(next)) = (s.door_open_since, s.next_buzz_at) {
        if at >= next {
            let mut n = next;
            while n <= at {
                n += l.door_alarm.every_s;
            }
            s.next_buzz_at = Some(n);
            if !s.latched {
                let mins = (at - since) / 60;
                s.set(Part::Buzzer, Setting::On, &format!("rule 3: door open {mins} min"), a);
                s.buzzer_off_at = Some(at + l.door_alarm.buzzer_max_s);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn l() -> Limits { Limits::from_yaml(include_str!("../../cold-room.yaml")).unwrap() }
    fn read(at: u32, c: f64) -> Event { Event::Reading { at, taken_at: at, celsius: c } }
    fn go(l: &Limits, mut s: State, ev: &[Event]) -> (State, Vec<Action>) {
        let mut all = vec![];
        for e in ev { let (n, a) = step(l, &s, e); s = n; all.extend(a); }
        (s, all)
    }

    #[test]
    fn between_4_and_5_nothing_changes_from_either_side() {
        let l = l();
        let (s, _) = go(&l, State::start(&l, false, 0), &[read(0, 4.5),
            Event::Command { at: 1, id: "c".into(), part: Part::Compressor, value: Setting::Off }, read(60, 4.6), read(120, 4.7)]);
        assert_eq!(s.compressor.commanded, Setting::Off);
        let (s, _) = go(&l, State::start(&l, false, 0), &[read(0, 5.1), read(60, 4.6), read(120, 4.7)]);
        assert_eq!(s.compressor.commanded, Setting::Full);
    }

    #[test]
    fn off_is_refused_during_the_full_run_even_below_5() {
        let l = l();
        let (s, a) = go(&l, State::start(&l, false, 0), &[read(0, 5.1), read(60, 4.5),
            Event::Command { at: 61, id: "c".into(), part: Part::Compressor, value: Setting::Off }]);
        assert!(matches!(a.last(), Some(Action::Refuse { reason, .. }) if reason.contains("4.0")));
        assert_eq!(s.compressor.commanded, Setting::Full);
        // With no reading yet, off fails closed: nothing shows the room is cold enough.
        let off = Event::Command { at: 5, id: "c".into(), part: Part::Compressor, value: Setting::Off };
        let (s, a) = go(&l, State::start(&l, false, 0), &[off]);
        assert!(matches!(a.last(), Some(Action::Refuse { reason, .. }) if reason.contains("no reading")));
        assert_eq!(s.compressor.commanded, Setting::On);
    }

    #[test]
    fn the_door_shutting_silences_the_buzzer_at_once() {
        let l = l();
        let mut ev = vec![read(0, 3.4), Event::Door { at: 0, open: true }];
        ev.extend((1..=121).map(|t| Event::Tick { at: t }));
        ev.push(Event::Door { at: 122, open: false });
        let (s, _) = go(&l, State::start(&l, false, 0), &ev);
        assert_eq!(s.buzzer.commanded, Setting::Off);
    }

    #[test]
    fn a_fault_clears_on_the_next_good_reading() {
        let l = l();
        let (s, _) = go(&l, State::start(&l, false, 0), &[read(0, 60.0), read(60, 3.4)]);
        assert!(s.fault.is_none());
        // Not a number is not a good reading: it starts a fault, and never clears one.
        let (s, _) = go(&l, State::start(&l, false, 0), &[read(0, f64::NAN)]);
        assert!(s.fault.is_some());
        let (s, _) = go(&l, State::start(&l, false, 0), &[Event::Tick { at: 200 }, read(201, f64::NAN)]);
        assert!(s.fault.is_some() && s.last_heard_at == 0);
        // A reading stamped in the future is refused, and never moves last_heard_at past now.
        let (s, _) = go(&l, State::start(&l, false, 0), &[Event::Reading { at: 10, taken_at: 100_000, celsius: 3.5 }]);
        assert!(s.fault.is_some() && s.last_heard_at == 0);
    }

    #[test]
    fn stock_at_risk_is_reported_once() {
        let l = l();
        let ev: Vec<Event> = (0..=40).map(|m| read(m * 60, 8.5)).collect();
        let (_, a) = go(&l, State::start(&l, false, 0), &ev);
        assert_eq!(a.iter().filter(|x| matches!(x, Action::Report { text } if text.contains("stock at risk"))).count(), 1);
    }
}
