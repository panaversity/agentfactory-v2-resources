//! The laptop board (Task 4): a stand-in for the cold room's controller.
//! It reads the limits file and the day's events, runs a simulated clock, feeds every event into device/rules,
//! carries the actions out and logs them. It decides nothing: every rule is in device/rules.
//! It has no network code at all, and it will not run without --no-network, which says so.
mod latch;

use latch::FileLatch;
use rules::{Action, Device, Event, Limits, Part, Setting};
use serde_json::{Value, json};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use std::process::ExitCode;

const USAGE: &str = "usage: laptop-board --no-network [--fixture FILE] [--limits FILE] [--latch FILE] [--log FILE]";

fn lab_path(rel: &str) -> PathBuf {
    // device/laptop-board -> the lab folder
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").join(rel)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if !args.iter().any(|a| a == "--no-network") {
        eprintln!("laptop-board: this board has no network link yet (Lab 42 adds it). Run it with --no-network.\n{USAGE}");
        return ExitCode::from(2);
    }
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).map(PathBuf::from);
    let fixture = opt("--fixture").unwrap_or_else(|| lab_path("fixtures/reference-day.jsonl"));
    let limits_file = opt("--limits").unwrap_or_else(|| lab_path("device/cold-room.yaml"));
    let log_file = opt("--log").unwrap_or_else(|| lab_path(".lab/day.log.jsonl"));
    // Without --latch, each run is a new device with no saved stop. With --latch, a second run is a restart.
    let kept = opt("--latch");
    let latch_file = kept.clone().unwrap_or_else(|| std::env::temp_dir().join(format!("laptop-board-{}.latch", std::process::id())));
    let result = run(&fixture, &limits_file, &log_file, latch_file.clone());
    if kept.is_none() {
        let _ = std::fs::remove_file(&latch_file); // this run's device is gone; the next run is a new one
    }
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("laptop-board: {e}");
            ExitCode::FAILURE
        }
    }
}

/// "2027-06-09T11:20:00+05:00" -> seconds since midnight on the device's clock.
fn seconds(at: &str) -> Result<u32, String> {
    let hms = at.get(11..19).ok_or_else(|| format!("bad time {at:?}"))?;
    let p: Vec<u32> = hms.split(':').map(|x| x.parse().map_err(|_| format!("bad time {at:?}"))).collect::<Result<_, _>>()?;
    Ok(p[0] * 3600 + p[1] * 60 + p[2])
}

fn clock(t: u32) -> String {
    format!("{:02}:{:02}:{:02}", t / 3600, t / 60 % 60, t % 60)
}

fn part(name: &str) -> Result<Part, String> {
    match name {
        "compressor" => Ok(Part::Compressor),
        "fan" => Ok(Part::Fan),
        "buzzer" => Ok(Part::Buzzer),
        _ => Err(format!("unknown actuator {name:?}")),
    }
}

fn setting(name: &str) -> Result<Setting, String> {
    match name {
        "off" => Ok(Setting::Off),
        "on" => Ok(Setting::On),
        "full" => Ok(Setting::Full),
        _ => Err(format!("unknown value {name:?}")),
    }
}

/// One fixture line -> one event, and the line to log for it. Translation only: nothing is decided here.
fn event(v: &Value) -> Result<(Event, Value), String> {
    let s = |k: &str| v[k].as_str().ok_or_else(|| format!("missing {k:?} in {v}"));
    let at = seconds(s("at")?)?;
    let t = clock(at);
    Ok(match s("type")? {
        "reading" => {
            let celsius = v["celsius"].as_f64().ok_or("reading without celsius")?;
            (Event::Reading { at, taken_at: at, celsius }, json!({"at": t, "kind": "reading", "celsius": celsius}))
        }
        "door" => {
            let open = v["open"].as_bool().ok_or("door without open")?;
            (Event::Door { at, open }, json!({"at": t, "kind": "door", "open": open}))
        }
        "button" => (Event::StopButton { at }, json!({"at": t, "kind": "button", "button": s("button")?, "by": v["by"]})),
        "reset" => {
            let by = v["by"].as_str().unwrap_or_default().to_string();
            let on_site = v["on_site"].as_bool().unwrap_or(false);
            (Event::Reset { at, on_site, by: by.clone() }, json!({"at": t, "kind": "reset", "by": by, "on_site": on_site}))
        }
        "command" => {
            let id = s("id")?.to_string();
            let e = Event::Command { at, id: id.clone(), part: part(s("actuator")?)?, value: setting(s("value")?)? };
            (e, json!({"at": t, "kind": "command", "id": id, "actuator": s("actuator")?, "value": s("value")?, "from": v["from"]}))
        }
        other => return Err(format!("unknown event type {other:?}")),
    })
}

struct Log {
    file: BufWriter<File>,
}

impl Log {
    fn line(&mut self, v: Value) -> Result<(), String> {
        println!("{}", human(&v));
        writeln!(self.file, "{v}").map_err(|e| e.to_string())
    }
}

fn human(v: &Value) -> String {
    let at = v["at"].as_str().unwrap_or("");
    let s = |k: &str| v[k].as_str().unwrap_or("").to_string();
    let what = match v["kind"].as_str().unwrap_or("") {
        "start" => format!("start  latched={} network=none", v["latched"]),
        "reading" => format!("reading  {} °C", v["celsius"]),
        "door" => format!("door  {}", if v["open"].as_bool() == Some(true) { "open" } else { "shut" }),
        "button" => format!("button  {} pressed by {}", s("button"), s("by")),
        "reset" => format!("reset  by {} on_site={}", s("by"), v["on_site"]),
        "command" => format!("command  {}: {} {} from {}", s("id"), s("actuator"), s("value"), s("from")),
        "action" => format!("ACTION  {} -> {}  ({})", s("actuator"), s("value"), s("reason")),
        "measured" => format!("measured  {} {}", s("actuator"), s("value")),
        "refused" => format!("REFUSED  {}: {}", s("command"), s("reason")),
        "fault" => format!("FAULT  {}", s("reason")),
        "report" => format!("report  {}", s("text")),
        "saved" => format!("saved  latch latched={}", v["latched"]),
        other => other.to_string(),
    };
    format!("{at}  {what}")
}

fn run(fixture: &PathBuf, limits_file: &PathBuf, log_file: &PathBuf, latch_file: PathBuf) -> Result<(), String> {
    let text = std::fs::read_to_string(limits_file).map_err(|e| format!("{}: {e}", limits_file.display()))?;
    let limits = Limits::from_yaml(&text)?;
    let day = std::fs::read_to_string(fixture).map_err(|e| format!("{}: {e}", fixture.display()))?;
    let mut events = Vec::new();
    for (n, line) in day.lines().enumerate().filter(|(_, l)| !l.trim().is_empty()) {
        let v: Value = serde_json::from_str(line).map_err(|e| format!("{} line {}: {e}", fixture.display(), n + 1))?;
        events.push(event(&v)?);
    }
    let (first, last) = match (events.first(), events.last()) {
        (Some(f), Some(l)) => (f.0.at(), l.0.at()),
        _ => return Err("the fixture has no events".into()),
    };
    if let Some(dir) = log_file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut log = Log { file: BufWriter::new(File::create(log_file).map_err(|e| format!("{}: {e}", log_file.display()))?) };

    let (mut device, actions) = Device::start(limits, FileLatch { path: latch_file }, first);
    log.line(json!({"at": clock(first), "kind": "start", "latched": device.state.latched, "network": "none"}))?;
    carry_out(&mut device, &mut log, first, actions)?;

    // The simulated clock: each second, that second's events in file order, then one tick.
    let mut next = 0;
    for t in first..=last {
        while next < events.len() && events[next].0.at() == t {
            let (e, line) = &events[next];
            log.line(line.clone())?;
            let actions = device.handle(e);
            carry_out(&mut device, &mut log, t, actions)?;
            next += 1;
        }
        let actions = device.handle(&Event::Tick { at: t });
        carry_out(&mut device, &mut log, t, actions)?;
    }
    log.file.flush().map_err(|e| e.to_string())
}

/// Carry the actions out on the simulated hardware, log each, and feed back what the hardware now measures.
fn carry_out(device: &mut Device<FileLatch>, log: &mut Log, t: u32, actions: Vec<Action>) -> Result<(), String> {
    let at = clock(t);
    for action in actions {
        match action {
            Action::Set { part, value, reason } => {
                log.line(json!({"at": at, "kind": "action", "actuator": part.name(), "value": value.name(), "reason": reason}))?;
                // The simulated actuator does what it is told, and its sensor says so.
                device.handle(&Event::Measured { at: t, part, value });
                log.line(json!({"at": at, "kind": "measured", "actuator": part.name(), "value": value.name()}))?;
            }
            Action::Refuse { id, reason } => log.line(json!({"at": at, "kind": "refused", "command": id, "reason": reason}))?,
            Action::Fault { reason } => log.line(json!({"at": at, "kind": "fault", "reason": reason}))?,
            Action::Report { text } => log.line(json!({"at": at, "kind": "report", "text": text}))?,
            Action::SaveLatch { latched } => log.line(json!({"at": at, "kind": "saved", "latched": latched}))?,
        }
    }
    Ok(())
}
