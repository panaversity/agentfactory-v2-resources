//! Lab 44: the device's clock. Milliseconds since the device powered on, as a chip's timer counts them.
//!
//! The line's devices (device/line-sim) keep every time as a `Millis`, and every sum, difference and comparison of
//! two times goes through the three functions here: `after`, `since` and `reached`. So there is one place in the
//! library that knows how the counter behaves, and the board only tells it the time.
//!
//! The laptop counts in 64 bits, which never wraps. A small chip often counts in 32, and a 32-bit millisecond
//! counter wraps back to zero after about 49.7 days (44.4).

/// A time on the device's clock: milliseconds since it powered on.
pub type Millis = u64;

/// Where the clock starts when the device powers on, and where every test's clock starts.
pub const START: Millis = 0;

/// The time `ms` milliseconds after `t`.
pub fn after(t: Millis, ms: u32) -> Millis {
    t + ms as Millis
}

/// How many milliseconds from `then` to `now`.
pub fn since(now: Millis, then: Millis) -> Millis {
    now - then
}

/// Has `now` reached `deadline`?
pub fn reached(now: Millis, deadline: Millis) -> bool {
    now >= deadline
}
