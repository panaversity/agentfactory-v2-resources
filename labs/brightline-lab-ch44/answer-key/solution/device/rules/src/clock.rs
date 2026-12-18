//! Lab 44: the device's clock. Milliseconds since the device powered on, as a chip's timer counts them.
//!
//! The line's devices (device/line-sim) keep every time as a `Millis`, and every sum, difference and comparison of
//! two times goes through the three functions here: `after`, `since` and `reached`. So there is one place in the
//! library that knows how the counter behaves, and the board only tells it the time.
//!
//! The laptop counts in 64 bits, which never wraps. A small chip often counts in 32, and a 32-bit millisecond
//! counter wraps back to zero after about 49.7 days (44.4). Task 7: with the `clock32` feature the clock is 32 bits
//! and starts 5 s before it wraps, so every test meets the wrap at once. The fix is here, in the library: sums and
//! differences wrap, and "has now reached the deadline" asks whether the deadline is less than half the counter
//! behind now, which holds across the wrap as long as no wait is longer than about 24 days.

/// A time on the device's clock: milliseconds since it powered on.
#[cfg(not(feature = "clock32"))]
pub type Millis = u64;
/// A time on the device's clock: milliseconds since it powered on, on a 32-bit counter that wraps.
#[cfg(feature = "clock32")]
pub type Millis = u32;

/// Where the clock starts when the device powers on, and where every test's clock starts.
#[cfg(not(feature = "clock32"))]
pub const START: Millis = 0;
/// Where the clock starts: 5 s before the 32-bit counter wraps, so the wrap comes early in every run.
#[cfg(feature = "clock32")]
pub const START: Millis = Millis::MAX - 4_999;

/// Half the counter: a deadline less than this far behind now has been reached; one further behind is still ahead.
const HALF: Millis = Millis::MAX / 2 + 1;

/// The time `ms` milliseconds after `t`.
pub fn after(t: Millis, ms: u32) -> Millis {
    t.wrapping_add(ms as Millis)
}

/// How many milliseconds from `then` to `now`.
pub fn since(now: Millis, then: Millis) -> Millis {
    now.wrapping_sub(then)
}

/// Has `now` reached `deadline`?
pub fn reached(now: Millis, deadline: Millis) -> bool {
    since(now, deadline) < HALF
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_wrap_is_just_another_millisecond() {
        let t = after(START, 5_000);
        assert_eq!(since(t, START), 5_000);
        assert!(reached(t, after(START, 4_999)));
        assert!(!reached(after(START, 4_999), t));
    }
}
