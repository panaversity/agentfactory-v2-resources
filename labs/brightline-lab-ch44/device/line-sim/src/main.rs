//! The line simulator (Lab 44): the board for the packing line. It reads the day's events, runs the device's clock,
//! feeds each event into the line's firmware (src/line.rs and the devices it wires), keeps the saved state in a folder
//! and logs what the line did and what it reported to the twin. It decides nothing: every rule is in the firmware.
//!
//!   cargo run -p line-sim -- [--fixture FILE] [--log FILE] [--state DIR] [--line DIR] [--until TIME]
//!
//! --fixture  the events (default fixtures/line-shift.jsonl); lines of a type it doesn't know are not for it
//! --log      where to write the log, one JSON object a line (default .lab/line.log.jsonl)
//! --state    a folder that keeps the line's saved state; a second run with the same folder is a restart
//! --line     the folder with conveyor.reference.yaml and arm.reference.yaml (default device/line-sim), once Task 1
//!            has written them; in the download the limits are written into the firmware, and this is not read
//! --until    keep the clock running to this time after the last event; without it, the clock runs on while anything on the line moves
//!
//! The fixture's events: `order` (blocks), `command` (device "line-1": id, value, expires_at), `arm_sensor` (stuck),
//! `button` (button "stop", device "line", "conveyor-1" or "arm-1", by), `reset` (by), `link` (up) and `restart`
//! (the board loses power for a moment: the device's clock starts again from its start).
use line_sim::{Input, Line, LineLimits, LineStore, Out, Saved};
use rules::clock::{self, Millis, START};

/// A command lives a minute; one claiming more than an hour is held to an hour on the device's clock.
const COMMAND_LIFE_CAP_MS: i64 = 3_600_000;
use serde_json::{Value, json};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

fn lab_path(rel: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").join(rel)
}

/// The saved state, in a file in the state folder.
struct FileStore(PathBuf);

impl LineStore for FileStore {
    fn load(&mut self) -> Result<Saved, String> {
        match std::fs::read_to_string(&self.0) {
            Ok(t) => serde_json::from_str(&t).map_err(|e| e.to_string()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Saved::default()),
            Err(e) => Err(e.to_string()),
        }
    }
    fn save(&mut self, saved: &Saved) -> Result<(), String> {
        let tmp = self.0.with_extension("tmp");
        std::fs::write(&tmp, serde_json::to_string(saved).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, &self.0).map_err(|e| e.to_string())
    }
}

/// An ISO time ("2027-06-09T09:40:11.700+05:00") as milliseconds since 1970, and its offset in minutes.
fn parse_time(at: &str) -> Result<(i64, i64), String> {
    let bad = || format!("bad time {at:?}");
    let n = |s: Option<&str>| s.and_then(|x| x.parse::<i64>().ok()).ok_or_else(bad);
    let (y, mo, d) = (n(at.get(0..4))?, n(at.get(5..7))?, n(at.get(8..10))?);
    let (h, mi, s) = (n(at.get(11..13))?, n(at.get(14..16))?, n(at.get(17..19))?);
    let mut rest = at.get(19..).ok_or_else(bad)?;
    let mut ms = 0;
    if let Some(frac) = rest.strip_prefix('.') {
        let digits: String = frac.chars().take_while(|c| c.is_ascii_digit()).collect();
        ms = n(Some(&format!("{:0<3}", &digits[..digits.len().min(3)])))?;
        rest = &frac[digits.len()..];
    }
    let off = if rest == "Z" { 0 } else {
        let sign = if rest.starts_with('-') { -1 } else { 1 };
        sign * (n(rest.get(1..3))? * 60 + n(rest.get(4..6))?)
    };
    // Days from 1970-01-01 to the date (H. Hinnant's days_from_civil).
    let yy = if mo <= 2 { y - 1 } else { y };
    let era = yy.div_euclid(400);
    let yoe = yy - era * 400;
    let doy = (153 * (if mo > 2 { mo - 3 } else { mo + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    Ok((((days * 24 + h) * 60 + mi - off) * 60_000 + s * 1000 + ms, off))
}

/// Milliseconds since 1970 back to an ISO time in the given offset.
fn show_time(ms: i64, off: i64) -> String {
    let local = ms + off * 60_000;
    let days = local.div_euclid(86_400_000);
    let t = local.rem_euclid(86_400_000);
    let z = days + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    let sign = if off < 0 { '-' } else { '+' };
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}{sign}{:02}:{:02}", t / 3_600_000, t / 60_000 % 60, t / 1000 % 60, t % 1000, off.abs() / 60, off.abs() % 60)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let fixture = opt("--fixture").map(PathBuf::from).unwrap_or_else(|| lab_path("fixtures/line-shift.jsonl"));
    let log = opt("--log").map(PathBuf::from).unwrap_or_else(|| lab_path(".lab/line.log.jsonl"));
    let line_dir = opt("--line").map(PathBuf::from).unwrap_or_else(|| lab_path("device/line-sim"));
    let kept = opt("--state").map(PathBuf::from);
    let state_dir = kept.clone().unwrap_or_else(|| std::env::temp_dir().join(format!("line-sim-{}", std::process::id())));
    let result = run(&fixture, &log, &state_dir, &line_dir, opt("--until"));
    if kept.is_none() {
        let _ = std::fs::remove_dir_all(&state_dir); // this run's line is gone; the next run is a new one
    }
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("line-sim: {e}");
            ExitCode::FAILURE
        }
    }
}

fn limits(_dir: &Path) -> Result<LineLimits, String> {
    Ok(LineLimits::built_in()) // Task 1: read each device's reference file from the --line folder instead
}

struct Board {
    line: Line<FileStore>,
    out: BufWriter<File>,
    /// The wall time, in ms since 1970, and the offset it is shown in.
    wall: i64,
    off: i64,
    /// The wall time the device's clock started at (its last power-on).
    boot: i64,
    link_up: bool,
    last_report: Option<Value>,
}

impl Board {
    /// The device's clock now: milliseconds since it powered on, counted the way the chip counts them.
    fn now(&self) -> Millis {
        clock::after(START, (self.wall - self.boot) as u32)
    }

    fn log(&mut self, v: Value) -> Result<(), String> {
        let mut v = v;
        v["at"] = json!(show_time(self.wall, self.off));
        writeln!(self.out, "{v}").map_err(|e| e.to_string())
    }

    fn carry(&mut self, outs: Vec<Out>) -> Result<(), String> {
        for o in outs {
            let v = match o {
                Out::Report(r) => {
                    let mut v = serde_json::to_value(&r).map_err(|e| e.to_string())?;
                    v["kind"] = json!("report");
                    v["sent"] = json!(self.link_up); // with the link down, the twin doesn't see it until it is back
                    self.last_report = Some(v.clone());
                    v
                }
                Out::Accepted { id } => json!({ "kind": "accepted", "command": id }),
                Out::Refused { id, reason } => json!({ "kind": "refused", "command": id, "reason": reason }),
                Out::Fault { device, why } => json!({ "kind": "fault", "device": device, "why": why }),
                Out::Halted { device, why } => json!({ "kind": "halted", "device": device, "why": why }),
                Out::Stopped { device } => json!({ "kind": "stopped", "device": device }),
                Out::Dropped { total } => json!({ "kind": "dropped", "total": total }),
                Out::Done => json!({ "kind": "done" }),
                Out::Reset { by } => json!({ "kind": "reset", "by": by }),
                Out::StoreFailed { why } => json!({ "kind": "store_failed", "why": why }),
            };
            self.log(v)?;
        }
        Ok(())
    }

    /// Run the clock to `to`: in steps of 100 ms while the line moves, or straight there while it is still.
    fn advance(&mut self, to: i64) -> Result<(), String> {
        while self.wall < to {
            self.wall = if self.line.busy() { (self.wall + 100).min(to) } else { to };
            let now = self.now();
            let outs = self.line.tick(now);
            self.carry(outs)?;
        }
        Ok(())
    }
}

fn run(fixture: &Path, log: &Path, state_dir: &Path, line_dir: &Path, until: Option<String>) -> Result<(), String> {
    let limits = limits(line_dir)?;
    let text = std::fs::read_to_string(fixture).map_err(|e| format!("{}: {e}", fixture.display()))?;
    let mut events: Vec<(i64, i64, Value)> = Vec::new();
    for (i, l) in text.lines().enumerate().filter(|(_, l)| !l.trim().is_empty()) {
        let v: Value = serde_json::from_str(l).map_err(|e| format!("line {}: {e}", i + 1))?;
        let kind = v["type"].as_str().unwrap_or("");
        let ours = match kind {
            "order" | "arm_sensor" | "reset" | "link" | "restart" => true,
            "command" => v["device"] == "line-1",
            "button" => matches!(v["device"].as_str(), Some("line" | "conveyor-1" | "arm-1")),
            _ => false,
        };
        if ours {
            let (ms, off) = parse_time(v["at"].as_str().unwrap_or(""))?;
            events.push((ms, off, v));
        }
    }
    events.sort_by_key(|e| e.0); // a stable sort: events at the same time keep the fixture's order
    let Some(&(first, off, _)) = events.first() else { return Err("no events for the line in the fixture".into()) };
    std::fs::create_dir_all(state_dir).map_err(|e| e.to_string())?;
    if let Some(p) = log.parent() {
        std::fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    let out = BufWriter::new(File::create(log).map_err(|e| format!("{}: {e}", log.display()))?);
    let store = || FileStore(state_dir.join("line-state.json"));
    let (line, outs) = Line::boot(limits.clone(), store(), START);
    let mut b = Board { line, out, wall: first, off, boot: first, link_up: true, last_report: None };
    b.carry(outs)?;
    for (at, _, v) in events {
        b.advance(at)?;
        let now = b.now();
        let s = |k: &str| v[k].as_str().unwrap_or("").to_string();
        let outs = match v["type"].as_str().unwrap_or("") {
            "order" => {
                let blocks = v["blocks"].as_u64().unwrap_or(0) as u32;
                b.log(json!({ "kind": "order", "blocks": blocks }))?;
                b.line.input(now, Input::Order { blocks })
            }
            "command" => {
                b.log(json!({ "kind": "command", "command": s("id"), "value": s("value") }))?;
                // The command's expiry on the device's clock: how long it had left when it arrived. One already past
                // its expiry gets a deadline of now.
                let left = match v["expires_at"].as_str() {
                    Some(e) => parse_time(e)?.0 - b.wall,
                    None => 0,
                };
                let deadline = if left <= 0 { now } else { clock::after(now, left.min(COMMAND_LIFE_CAP_MS) as u32) };
                b.line.input(now, Input::Command { id: s("id"), value: s("value"), deadline })
            }
            "arm_sensor" => {
                let stuck = v["stuck"].as_bool().unwrap_or(false);
                b.log(json!({ "kind": "sensor", "device": "arm-1", "stuck": stuck }))?;
                b.line.input(now, Input::ArmSensor { stuck })
            }
            "button" => {
                b.log(json!({ "kind": "button", "device": s("device"), "by": s("by") }))?;
                b.line.input(now, Input::Button { device: s("device"), by: s("by") })
            }
            "reset" => b.line.input(now, Input::Reset { by: s("by") }),
            "link" => {
                b.link_up = v["up"].as_bool().unwrap_or(true);
                b.log(json!({ "kind": "link", "up": b.link_up }))?;
                if b.link_up {
                    if let Some(mut r) = b.last_report.clone() {
                        r["sent"] = json!(true);
                        r["resent"] = json!(true); // the twin gets the line as it is now, once the link is back
                        b.log(r)?;
                    }
                }
                Vec::new()
            }
            "restart" => {
                // The power dips: the line's firmware starts again from its saved state, and its clock from START.
                b.log(json!({ "kind": "restart" }))?;
                b.boot = b.wall;
                let (line, outs) = Line::boot(limits.clone(), store(), START);
                b.line = line;
                outs
            }
            _ => Vec::new(),
        };
        b.carry(outs)?;
    }
    if let Some(u) = until {
        let (to, _) = parse_time(&u)?;
        b.advance(to)?;
    } else {
        // No --until: run on while anything on the line moves, so a fault or the order's end after the last event
        // still happens. A day at most.
        let limit = b.wall + 86_400_000;
        while b.line.busy() && b.wall < limit {
            let to = b.wall + 100;
            b.advance(to)?;
        }
    }
    b.out.flush().map_err(|e| e.to_string())
}
