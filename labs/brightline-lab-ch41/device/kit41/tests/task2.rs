// Lab 41, Task 2: the rules, with hysteresis. The lab ships this test; do not change it.
mod common;
use common::*;
use rules::{Event, Part, Setting, State};

#[test]
fn hysteresis_4_6_keeps_the_compressor_as_it_was_both_ways() {
    let l = limits();
    // Off: switched off by a command at 4.5 °C (allowed below 5.0), then 4.6 and 4.7.
    let (s, a) = run(&l, State::start(&l, false, 0), &[reading(0, 4.5), command(1, "off-at-4.5", Part::Compressor, Setting::Off)]);
    assert!(refusal(&a, "off-at-4.5").is_none(), "'off' at 4.5 °C is allowed: {a:?}");
    assert_eq!(s.compressor.commanded, Setting::Off);
    let (s, _) = run(&l, s, &[reading(60, 4.6), reading(120, 4.7)]);
    assert_eq!(s.compressor.commanded, Setting::Off, "off at 4.6 and 4.7 °C stays off");
    // At full: above 5.0, then back to 4.6.
    let (s, _) = run(&l, State::start(&l, false, 0), &[reading(0, 5.1)]);
    assert_eq!(s.compressor.commanded, Setting::Full);
    let (s, _) = run(&l, s, &[reading(60, 4.6)]);
    assert_eq!(s.compressor.commanded, Setting::Full, "at full at 4.6 °C stays at full");
}

#[test]
fn full_above_5_0_and_released_below_4_0() {
    let l = limits();
    let (s, a) = run(&l, State::start(&l, false, 0), &[reading(0, 5.0)]);
    assert!(sets(&a, Part::Compressor).is_empty() && s.compressor.commanded == Setting::On, "5.0 is not above 5.0");
    let (s, a) = run(&l, s, &[reading(60, 5.1)]);
    assert_eq!(sets(&a, Part::Compressor), vec![Setting::Full], "5.1 °C runs it at full");
    let (s, a) = run(&l, s, &[reading(120, 4.0)]);
    assert!(sets(&a, Part::Compressor).is_empty() && s.compressor.commanded == Setting::Full, "4.0 is not below 4.0");
    let (s, a) = run(&l, s, &[reading(180, 3.9)]);
    assert_eq!(sets(&a, Part::Compressor).len(), 1, "3.9 °C releases it");
    assert_ne!(s.compressor.commanded, Setting::Full, "released");
}

#[test]
fn off_above_5_0_is_refused_with_the_limit_and_never_clamped() {
    let l = limits();
    let (s, a) = run(&l, State::start(&l, false, 0), &[reading(0, 5.2), command(1, "off-at-5.2", Part::Compressor, Setting::Off)]);
    let reason = refusal(&a, "off-at-5.2").expect("'off' at 5.2 °C is refused");
    assert!(reason.contains("5.0"), "the reason quotes the limit: {reason}");
    assert_eq!(s.compressor.commanded, Setting::Full, "the compressor keeps running at full");
    // Never clamped: a value the fan does not have is refused, not turned into the nearest one.
    let (s, a) = run(&l, s, &[command(2, "fan-full", Part::Fan, Setting::Full)]);
    assert!(refusal(&a, "fan-full").is_some(), "the fan has no 'full': refused");
    assert!(sets(&a, Part::Fan).is_empty() && s.fan.commanded == Setting::On, "and nothing else was set instead");
}

#[test]
fn door_open_2_minutes_buzzes_at_most_10_seconds_then_every_2_minutes() {
    let l = limits();
    let mut events = vec![reading(0, 3.4), Event::Door { at: 0, open: true }];
    for t in 1..=300 {
        if t % 60 == 0 { events.push(reading(t, 3.5)); }
        events.push(Event::Tick { at: t });
    }
    let mut s = State::start(&l, false, 0);
    let mut on = Vec::new();
    let mut off = Vec::new();
    for e in &events {
        let (next, a) = rules::step(&l, &s, e);
        s = next;
        let t = match e { Event::Tick { at } | Event::Reading { at, .. } | Event::Door { at, .. } => *at, _ => 0 };
        for v in sets(&a, Part::Buzzer) {
            if v == Setting::On { on.push(t) } else { off.push(t) }
        }
    }
    assert_eq!(on, vec![120, 240], "buzzer at 2 minutes, then every 2 minutes");
    assert!(off.len() == 2 && off[0] - 120 <= 10 && off[1] - 240 <= 10, "each sound lasts at most 10 seconds: off at {off:?}");
}

#[test]
fn an_impossible_or_stale_reading_goes_to_the_safe_state() {
    let l = limits();
    let safe = |s: &State| (s.compressor.commanded, s.fan.commanded, s.buzzer.commanded) == (Setting::On, Setting::On, Setting::Off);
    let (s, a) = run(&l, State::start(&l, false, 0), &[reading(0, 3.4), reading(60, 60.0)]);
    assert!(faults(&a) == 1 && s.fault.is_some() && safe(&s), "60 °C: safe state and one fault");
    let (s, a) = run(&l, State::start(&l, false, 0), &[reading(0, 3.4), Event::Reading { at: 250, taken_at: 69, celsius: 3.5 }]);
    assert!(faults(&a) == 1 && s.fault.is_some() && safe(&s), "a reading 181 seconds old: safe state and one fault");
    let (s, a) = run(&l, State::start(&l, false, 0), &[reading(0, 3.4), Event::Tick { at: 180 }]);
    assert!(faults(&a) == 0 && s.fault.is_none(), "180 seconds without a reading is not yet stale");
    let (s, a) = run(&l, s, &[Event::Tick { at: 181 }, Event::Tick { at: 182 }]);
    assert!(faults(&a) == 1 && safe(&s), "a sensor silent for 181 seconds: one fault, not one a tick");
}
