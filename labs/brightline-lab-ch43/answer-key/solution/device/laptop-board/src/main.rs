//! The laptop board (Lab 41, Task 4): a stand-in for the cold room's controller.
//! It reads the reference file and the day's events, runs a simulated clock, feeds every event into device/rules,
//! carries the actions out and logs them. It decides nothing: every rule is in device/rules.
//! Lab 42: with --twin it keeps one link to the twin through device/link (uplink.rs drives it); with --no-network it
//! opens nothing at all. It runs only when told which: it has no network code of its own.
//! Lab 43: it gives the rules the device's resume list (--resume-list FILE), and feeds in each signed resume the
//! fixture holds. The rules check it; the board only carries it in.
mod latch;
mod uplink;

use latch::FileLatch;
use uplink::Uplink;
use rules::{Action, Device, Event, Limits, Part, ResumeList, Setting};
use serde_json::{Value, json};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use std::process::ExitCode;

const USAGE: &str = "usage: laptop-board (--no-network | --twin wss://HOST[:PORT]/link [--key FILE] [--ca FILE]) \
[--fixture FILE] [--reference FILE | --limits FILE] [--resume-list FILE] [--latch FILE] [--log FILE] [--clock-skew-s SECONDS]";

fn lab_path(rel: &str) -> PathBuf {
    // device/laptop-board -> the lab folder
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").join(rel)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).map(PathBuf::from);
    let offline = args.iter().any(|a| a == "--no-network");
    let twin = args.iter().position(|a| a == "--twin").and_then(|i| args.get(i + 1)).cloned();
    if offline == twin.is_some() {
        eprintln!("laptop-board: say how it runs: --no-network (no link at all) or --twin wss://... (one link to the twin).\n{USAGE}");
        return ExitCode::from(2);
    }
    let fixture = opt("--fixture").unwrap_or_else(|| lab_path("fixtures/reference-day.jsonl"));
    // Lab 42: the limits come from the reference file, unless a Lab 41 limits file is named.
    let limits_file = match opt("--limits") {
        Some(f) => Source::Limits(f),
        None => Source::Reference(opt("--reference").unwrap_or_else(|| lab_path("device/cold-room.reference.yaml"))),
    };
    let uplink = match twin {
        None => None,
        Some(url) => {
            let key = opt("--key").unwrap_or_else(|| lab_path("fixtures/test-keys/device.key.pem"));
            let ca = opt("--ca").or_else(|| Some(lab_path("fixtures/certs/issuer.pem")).filter(|p| p.exists()));
            let skew = args.iter().position(|a| a == "--clock-skew-s").and_then(|i| args.get(i + 1)).and_then(|s| s.parse().ok()).unwrap_or(0);
            match Uplink::new(&url, &key, ca.as_deref(), skew) {
                Ok(u) => Some(u),
                Err(e) => {
                    eprintln!("laptop-board: {e}");
                    return ExitCode::FAILURE;
                }
            }
        }
    };
    let log_file = opt("--log").unwrap_or_else(|| lab_path(".lab/day.log.jsonl"));
    // Without --latch, each run is a new device with no saved stop. With --latch, a second run is a restart.
    let kept = opt("--latch");
    let latch_file = kept.clone().unwrap_or_else(|| std::env::temp_dir().join(format!("laptop-board-{}.latch", std::process::id())));
    // Lab 43: the device's resume list. Made by scripts/phone.mjs from the test keys; without it, no resume can pass.
    let resume_list = opt("--resume-list").or_else(|| Some(lab_path("fixtures/keys/resume-list.yaml")).filter(|p| p.exists()));
    let result = run(&fixture, &limits_file, resume_list.as_ref(), &log_file, latch_file.clone(), uplink);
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

/// Where the limits come from: the reference file (Lab 42) or a Lab 41 limits file.
enum Source {
    Reference(PathBuf),
    Limits(PathBuf),
}

/// What a fixture line is. Most are for the device; the router's power is for the link; the rest are for the twin.
enum Line {
    Device(Event, Value),
    Router { on: bool },
    NotForTheDevice,
}

/// One fixture line -> what it is. Translation only: nothing is decided here.
fn line(v: &Value) -> Result<Line, String> {
    match v["type"].as_str() {
        Some("router") => Ok(Line::Router { on: v["power"].as_str() == Some("on") }),
        // The worker's commands and the twin's own view of the gap are played to the twin by the kit, not to the device.
        Some("worker_command") | Some("twin") => Ok(Line::NotForTheDevice),
        _ => event(v).map(|(e, l)| Line::Device(e, l)),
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
        "resume" => {
            let by = s("by")?.to_string();
            let e = Event::Resume { at, by: by.clone(), payload: s("payload")?.to_string(), signature: v["signature"].as_str().unwrap_or_default().to_string() };
            (e, json!({"at": t, "kind": "resume", "by": by}))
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
        "resume" => format!("resume  signed by {}", s("by")),
        "command" => format!("command  {}: {} {} from {}", s("id"), s("actuator"), s("value"), s("from")),
        "action" => format!("ACTION  {} -> {}  ({})", s("actuator"), s("value"), s("reason")),
        "measured" => format!("measured  {} {}", s("actuator"), s("value")),
        "refused" => format!("REFUSED  {}: {}", s("command"), s("reason")),
        "fault" => format!("FAULT  {}", s("reason")),
        "report" => format!("report  {}", s("text")),
        "saved" => format!("saved  latch latched={}", v["latched"]),
        "link_open" => format!("LINK open to {} (sent {} kept readings)", s("twin"), v["kept"]),
        "link_refused" => format!("LINK REFUSED  {}", s("reason")),
        "link_lost" => format!("LINK lost  {}", s("reason")),
        "dropped" => format!("dropped  {}", s("text")),
        "from_twin" => format!("from the twin  {} {}", s("type"), s("text")),
        other => other.to_string(),
    };
    format!("{at}  {what}")
}

fn run(fixture: &PathBuf, source: &Source, resume_list: Option<&PathBuf>, log_file: &PathBuf, latch_file: PathBuf, mut uplink: Option<Uplink>) -> Result<(), String> {
    let read = |p: &PathBuf| std::fs::read_to_string(p).map_err(|e| format!("{}: {e}", p.display()));
    let limits = match source {
        Source::Reference(p) => Limits::from_reference_yaml(&read(p)?)?,
        Source::Limits(p) => Limits::from_yaml(&read(p)?)?,
    };
    let day = read(fixture)?;
    let mut events: Vec<(u32, Line, Value)> = Vec::new();
    for (n, text) in day.lines().enumerate().filter(|(_, l)| !l.trim().is_empty()) {
        let v: Value = serde_json::from_str(text).map_err(|e| format!("{} line {}: {e}", fixture.display(), n + 1))?;
        let at = seconds(v["at"].as_str().ok_or_else(|| format!("{} line {}: no time", fixture.display(), n + 1))?)?;
        events.push((at, line(&v)?, v));
    }
    let (first, last) = match (events.first(), events.last()) {
        (Some(f), Some(l)) => (f.0, l.0),
        _ => return Err("the fixture has no events".into()),
    };
    if let Some(u) = uplink.as_mut() {
        u.clock(&events.iter().map(|(t, _, v)| (*t, v)).collect::<Vec<_>>());
    }
    if let Some(dir) = log_file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut log = Log { file: BufWriter::new(File::create(log_file).map_err(|e| format!("{}: {e}", log_file.display()))?) };

    let (mut device, actions) = Device::start(limits, FileLatch { path: latch_file }, first);
    if let Some(p) = resume_list {
        device.set_resume_list(ResumeList::from_yaml(&read(p)?)?);
    }
    let network = uplink.as_ref().map(|u| json!(u.twin())).unwrap_or(json!("none"));
    log.line(json!({"at": clock(first), "kind": "start", "latched": device.state.latched, "network": network}))?;
    carry_out(&mut device, &mut log, first, actions)?;

    // The simulated clock: each second, the link first (open it, or ping it), then that second's events in file
    // order, then one tick. The link runs on the same clock, so its waits and pings are the device's seconds.
    let mut next = 0;
    for t in first..=last {
        if let Some(u) = uplink.as_mut() {
            u.service(t, &mut |v| log.line(v))?;
        }
        while next < events.len() && events[next].0 == t {
            match &events[next].1 {
                Line::Device(e, line) => {
                    log.line(line.clone())?;
                    let actions = device.handle(e);
                    carry_out(&mut device, &mut log, t, actions)?;
                    if let Some(u) = uplink.as_mut() {
                        u.report(t, e, &device.state, &mut |v| log.line(v))?;
                    }
                }
                Line::Router { on } => {
                    if let Some(u) = uplink.as_mut() {
                        u.router(t, *on, &mut |v| log.line(v))?;
                    }
                }
                Line::NotForTheDevice => {}
            }
            next += 1;
        }
        let actions = device.handle(&Event::Tick { at: t });
        carry_out(&mut device, &mut log, t, actions)?;
    }
    if let Some(u) = uplink.as_mut() {
        u.finish(last, &mut |v| log.line(v))?;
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
