//! Lab 45, Task 5: the rules library's self-test. A new firmware version runs it in its health check, before it marks
//! itself good: if the rules it was built with don't behave as the rules must, the board goes back to the old version.
//! Hardware-free like the rest: four short scenarios on the board's own limits, in memory.
use crate::limits::{Limits, Setting};
use crate::step::{Action, Event, Part, State, step};

pub fn self_test(limits: &Limits) -> Result<(), String> {
    let s0 = State::start(limits, false, 0);
    let mid = (limits.target_range.min_c + limits.target_range.max_c) / 2.0;
    // 1. An ordinary reading is no fault.
    let (s1, a) = step(limits, &s0, &Event::Reading { at: 60, taken_at: 60, celsius: mid });
    if a.iter().any(|x| matches!(x, Action::Fault { .. })) {
        return Err(format!("self-test: a reading of {mid:.1} °C made a fault"));
    }
    // 2. Rule 1: above the limit, the compressor runs at full.
    let hot = limits.compressor.full_above_c + 1.0;
    let (_, a) = step(limits, &s1, &Event::Reading { at: 120, taken_at: 120, celsius: hot });
    if !a.iter().any(|x| matches!(x, Action::Set { part: Part::Compressor, value: Setting::Full, .. })) {
        return Err(format!("self-test: rule 1 didn't run the compressor at full at {hot:.1} °C"));
    }
    // 3. Rule 4: a reading the sensor can't give is a fault.
    let wild = limits.readings.plausible_max_c + 10.0;
    let (_, a) = step(limits, &s1, &Event::Reading { at: 120, taken_at: 120, celsius: wild });
    if !a.iter().any(|x| matches!(x, Action::Fault { .. })) {
        return Err(format!("self-test: rule 4 took {wild:.1} °C as a reading"));
    }
    // 4. Rule 5: the stop latches, and only a named person on site can reset it.
    let (s2, a) = step(limits, &s1, &Event::StopButton { at: 180 });
    if !a.iter().any(|x| matches!(x, Action::SaveLatch { latched: true })) || !s2.latched {
        return Err("self-test: rule 5 didn't latch the stop".into());
    }
    let (s3, _) = step(limits, &s2, &Event::Reset { at: 240, on_site: false, by: "worker".into() });
    if !s3.latched {
        return Err("self-test: a reset from off site cleared the stop".into());
    }
    Ok(())
}
