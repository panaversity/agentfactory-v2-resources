// Lab 44, Task 7: the device's clock (device/rules/src/clock.rs). The lab ships this test; do not change it.
// Every time starts from `clock::START`. On the laptop's 64-bit clock that is 0. With Task 7's 32-bit option it should
// be just before the counter wraps, so every expiry here crosses the wrap (44.4).
use rules::clock::{self, Millis, START};

#[test]
fn a_time_after_start_is_later_by_exactly_that_much() {
    for ms in [1u32, 500, 6_400, 60_000, 7_200_000] {
        assert_eq!(clock::since(clock::after(START, ms), START), ms as Millis, "{ms} ms after the start");
    }
}

#[test]
fn an_expiry_a_minute_ahead_is_not_reached_until_the_minute_is_up() {
    let issued = clock::after(START, 2_000);
    let expires = clock::after(issued, 60_000);
    assert!(!clock::reached(issued, expires), "not reached when issued");
    assert!(!clock::reached(clock::after(issued, 59_999), expires), "not reached 1 ms before");
    assert!(clock::reached(clock::after(issued, 60_000), expires), "reached on the minute");
    assert!(clock::reached(clock::after(issued, 61_000), expires), "still reached after it");
}

#[test]
fn a_half_second_watch_fires_on_the_half_second() {
    // The arm's sensor watch: it stops itself when the sensor hasn't changed for 500 ms.
    let changed = clock::after(START, 4_800);
    for (later, fired) in [(0u32, false), (100, false), (499, false), (500, true), (800, true)] {
        let now = clock::after(changed, later);
        assert_eq!(clock::since(now, changed) >= 500, fired, "{later} ms after the sensor last changed");
    }
}

#[test]
fn a_deadline_that_has_passed_stays_passed_for_hours() {
    let deadline = clock::after(START, 1_000);
    for later in [1_000u32, 60_000, 3_600_000, 7_200_000] {
        assert!(clock::reached(clock::after(deadline, later), deadline), "{later} ms after the deadline");
    }
}
