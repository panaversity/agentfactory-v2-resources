// Lab 41, Task 1: the cold room's limits. The lab ships this test; do not change it.
mod common;
use common::*;
use rules::{Limits, Setting, State};

#[test]
fn cold_room_yaml_holds_the_limits_from_the_chapter() {
    let l = limits();
    assert_eq!((l.target_range.min_c, l.target_range.max_c), (2.0, 5.0), "target range");
    assert_eq!(l.compressor.full_above_c, 5.0, "runs at full above");
    assert_eq!(l.compressor.release_below_c, 4.0, "released below");
    assert_eq!(l.compressor.no_off_above_c, 5.0, "no 'off' above");
    assert_eq!((l.door_alarm.after_s, l.door_alarm.every_s, l.door_alarm.buzzer_max_s), (120, 120, 10), "door alarm");
    assert_eq!((l.stock_at_risk.above_c, l.stock_at_risk.for_s), (8.0, 1800), "stock at risk");
    assert_eq!((l.readings.every_s, l.readings.stale_after_s), (60, 180), "readings");
    assert_eq!((l.readings.plausible_min_c, l.readings.plausible_max_c), (-30.0, 50.0), "a reading outside this is impossible");
    assert_eq!((l.safe_state.compressor, l.safe_state.fan, l.safe_state.buzzer), (Setting::On, Setting::On, Setting::Off), "safe state");
    assert_eq!((l.stop_state.compressor, l.stop_state.fan, l.stop_state.buzzer), (Setting::On, Setting::Off, Setting::Off), "stop state");
}

#[test]
fn a_release_above_run_at_full_refuses_to_start() {
    let err = Limits::from_yaml(&read("limits/release-above-full.yaml"))
        .err()
        .expect("release at 5.5 °C, above the 5.0 °C run-at-full: must refuse to start");
    assert!(err.contains("5.5") && err.contains("5.0"), "the reason names both limits: {err}");
}

#[test]
fn a_missing_limit_refuses_to_start() {
    assert!(Limits::from_yaml(&read("limits/missing-stale.yaml")).is_err(), "no stale-reading time: must refuse to start");
}

#[test]
fn commanded_and_measured_are_two_fields() {
    let l = limits();
    let s = State::start(&l, false, 0);
    for (name, out) in [("compressor", &s.compressor), ("fan", &s.fan), ("buzzer", &s.buzzer)] {
        let _commanded: Setting = out.commanded;
        assert_eq!(out.measured, None, "{name}: nothing is measured until the device reports it");
    }
    // A reading that makes the device act changes what is commanded, not what is measured.
    let (s, _) = run(&l, s, &[reading(0, 5.1)]);
    assert_eq!(s.compressor.commanded, Setting::Full);
    assert_eq!(s.compressor.measured, None, "commanded is not measured: the device has not confirmed it");
}
