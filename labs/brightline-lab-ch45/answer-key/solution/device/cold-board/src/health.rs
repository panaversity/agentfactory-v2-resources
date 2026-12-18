//! Task 5: the health check a new version runs on its first reading, before it marks itself good (45.3). Every check
//! must pass: the sensor reads something possible and close to what the board read before the update; the link
//! opens; device/rules passes its own self-test; the stop latch reads. A check that only asks "did it start and link"
//! would pass 1.4.0, which starts and links fine and reads 38.1 °C in a room at 3.4 °C.
use crate::day::clock;
use crate::latch::FileLatch;
use rules::{LatchStore, Limits};
use serde_json::{Value, json};
use std::path::Path;

/// How far the first reading after an update may be from the last one before it. A cold room doesn't move 2 °C in
/// the minute or two an update takes; a wrong unit, a wrong scale or a wrong sensor does.
pub const CLOSE_C: f64 = 2.0;

pub struct Health {
    pub passed: bool,
    pub checks: Vec<Value>,
    pub reason: String,
}

/// The last reading a good version took, kept in the board's folder so an update can compare with it.
pub fn remember(file: &Path, t: u32, celsius: f64) -> Result<(), String> {
    crate::boot::write_atomic(file, json!({"at": clock(t), "celsius": celsius}).to_string().as_bytes())
}

pub fn check(limits: &Limits, last_file: &Path, read: f64, link_up: bool, latch_file: &Path) -> Health {
    let mut checks = Vec::new();
    let mut fail = Vec::new();
    let mut add = |name: &str, ok: bool, why: String| {
        if !ok {
            fail.push(why.clone());
        }
        checks.push(json!({"check": name, "ok": ok, "why": why}));
    };
    let r = &limits.readings;
    let last = std::fs::read_to_string(last_file).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["celsius"].as_f64());
    let possible = read >= r.plausible_min_c && read <= r.plausible_max_c;
    let close = last.is_none_or(|l| (read - l).abs() <= CLOSE_C);
    let why = match (possible, close, last) {
        (true, true, Some(l)) => format!("temperature {read:.1} °C, {l:.1} °C before the update"),
        (true, true, None) => format!("temperature {read:.1} °C (no reading from before the update to compare)"),
        (false, _, _) => format!("temperature {read:.1} °C is outside what the sensor can read ({:.1} to {:.1} °C)", r.plausible_min_c, r.plausible_max_c),
        (true, false, Some(l)) => format!("temperature {read:.1} °C is not possible: it read {l:.1} °C before the update, more than {CLOSE_C:.1} °C away"),
        (true, false, None) => unreachable!(),
    };
    add("sensor", possible && close, why);
    add("link", link_up, if link_up { "the link opens".into() } else { "the link to the gateway doesn't open".into() });
    match rules::self_test(limits) {
        Ok(()) => add("rules", true, "device/rules passes its self-test".into()),
        Err(e) => add("rules", false, e),
    }
    match (FileLatch { path: latch_file.to_path_buf() }).load() {
        Ok(latched) => add("latch", true, format!("the stop latch reads ({})", if latched { "latched" } else { "clear" })),
        Err(e) => add("latch", false, format!("the stop latch can't be read: {e}")),
    }
    Health { passed: fail.is_empty(), checks, reason: fail.join("; ") }
}
