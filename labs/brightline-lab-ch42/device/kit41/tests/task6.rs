// Lab 41, Task 6 (extension): two rules that disagree. The lab ships this test; do not change it.
// The kit runs it only once NOTES.md records your Task 6 decision.
mod common;
use common::*;
use rules::Limits;

#[test]
fn the_night_setback_as_asked_refuses_to_start() {
    // The setback written in as asked: the range raised to 6.0 °C, the compressor still at full above 5.0 °C.
    let err = Limits::from_yaml(&read("limits/night-setback.yaml"))
        .err()
        .expect("a range up to 6.0 °C with run-at-full at 5.0 °C: two limits disagree, so it must refuse to start");
    assert!(err.contains("6.0") && err.contains("5.0"), "the reason names both limits: {err}");
}

#[test]
fn cold_room_yaml_still_loads_and_agrees_with_itself() {
    let l = limits();
    assert!(l.target_range.max_c <= l.compressor.full_above_c, "whatever you decided, the range and the full-run limit agree");
}
