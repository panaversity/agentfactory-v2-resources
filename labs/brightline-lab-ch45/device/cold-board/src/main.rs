//! The cold-room board, simulated (Lab 45). The board is a folder standing in for the chip's flash.
//!
//!   cold-board --board DIR flash --image FILE --device NAME [--role test|production] [--trust FILE]
//!   cold-board --board DIR install --image FILE [--sig FILE]
//!   cold-board --board DIR run --events FILE --log FILE
//!   cold-board --board DIR status
//!
//! `flash` is the factory, by cable: it writes an image and the board's settings. `install` is an update over the air.
//! `run` starts the board and runs it on a day's events through device/rules, logging JSON lines. `status` prints what
//! the board holds, as JSON.
//!
//! As shipped the board has ONE slot (slot-a.json) and installs whatever it is given, over the image it runs: no
//! signature, no version check, no health check and nothing to go back to. The role and the trust list `flash` is
//! given are kept in board.json, and not yet used.
mod day;
#[allow(dead_code)] // the simulation offers more than the shipped board uses
mod image;
mod latch;
#[allow(dead_code)]
mod memory;

use day::{Ev, clock};
use image::Image;
use latch::FileLatch;
use rules::{Action, Device, Event, Limits, Part, Setting};
use serde_json::{Value, json};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

const USAGE: &str = "usage: cold-board --board DIR (flash --image FILE --device NAME [--role test|production] [--trust FILE] \
| install --image FILE [--sig FILE] | run --events FILE --log FILE | status)";

fn lab_path(rel: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").join(rel)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let Some(board) = opt("--board").map(PathBuf::from) else {
        eprintln!("{USAGE}");
        return ExitCode::from(2);
    };
    let command = args.iter().find(|a| ["flash", "install", "run", "status"].contains(&a.as_str())).cloned().unwrap_or_default();
    let result = match command.as_str() {
        "flash" => flash(&board, opt("--image"), opt("--device"), opt("--role"), opt("--trust")),
        "install" => install(&board, opt("--image")),
        "run" => run(&board, opt("--events"), opt("--log")),
        "status" => status(&board).map(|s| println!("{s}")),
        _ => Err(USAGE.to_string()),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("cold-board: {e}");
            ExitCode::FAILURE
        }
    }
}

fn need(v: Option<String>, what: &str) -> Result<PathBuf, String> {
    v.map(PathBuf::from).ok_or_else(|| format!("{what} is needed.\n{USAGE}"))
}

fn write_json(p: &Path, v: &Value) -> Result<(), String> {
    // A new file renamed over the old, so a power cut never leaves half a file.
    let tmp = p.with_extension("tmp");
    std::fs::write(&tmp, serde_json::to_string_pretty(v).unwrap() + "\n").map_err(|e| format!("{}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, p).map_err(|e| format!("{}: {e}", p.display()))
}

fn flash(board: &Path, image: Option<String>, device: Option<String>, role: Option<String>, trust: Option<String>) -> Result<(), String> {
    let image = need(image, "--image")?;
    let img = Image::from_file(&image)?;
    std::fs::create_dir_all(board).map_err(|e| format!("{}: {e}", board.display()))?;
    std::fs::write(board.join("slot-a.json"), &img.bytes).map_err(|e| e.to_string())?;
    let trust = match trust {
        Some(t) => Some(std::fs::read_to_string(&t).map_err(|e| format!("{t}: {e}"))?),
        None => None,
    };
    let device = device.unwrap_or_else(|| "cold-room-1".into());
    write_json(&board.join("board.json"), &json!({"device": device, "role": role.unwrap_or_else(|| "test".into()), "trust": trust}))?;
    println!("{}", json!({"flashed": true, "slot": "a", "version": img.version}));
    Ok(())
}

/// As shipped: whatever it is given goes over the one slot. Tasks 4 and 5 change this.
fn install(board: &Path, image: Option<String>) -> Result<(), String> {
    let img = Image::from_file(&need(image, "--image")?)?;
    std::fs::write(board.join("slot-a.json"), &img.bytes).map_err(|e| e.to_string())?;
    println!("{}", json!({"installed": true, "slot": "a", "version": img.version}));
    Ok(())
}

fn status(board: &Path) -> Result<Value, String> {
    let img = Image::from_file(&board.join("slot-a.json"))?;
    Ok(json!({"running": img.version, "slots": {"a": img.version}}))
}

struct Log(std::io::BufWriter<std::fs::File>);

impl Log {
    fn line(&mut self, v: Value) -> Result<(), String> {
        writeln!(self.0, "{v}").map_err(|e| e.to_string())
    }
}

fn part(name: &str) -> Option<Part> {
    match name {
        "compressor" => Some(Part::Compressor),
        "fan" => Some(Part::Fan),
        "buzzer" => Some(Part::Buzzer),
        _ => None,
    }
}

fn setting(name: &str) -> Option<Setting> {
    match name {
        "off" => Some(Setting::Off),
        "on" => Some(Setting::On),
        "full" => Some(Setting::Full),
        _ => None,
    }
}

/// What the board holds while it runs, for the memory the simulation says it has left.
struct Held {
    kept: usize,
    command_ids: usize,
    alarm: bool,
}

fn run(board: &Path, events: Option<String>, log: Option<String>) -> Result<(), String> {
    let events = need(events, "--events")?;
    let log_file = need(log, "--log")?;
    let day = day::read(&std::fs::read_to_string(&events).map_err(|e| format!("{}: {e}", events.display()))?)?;
    let limits = Limits::from_reference_yaml(&std::fs::read_to_string(lab_path("device/cold-room.reference.yaml")).map_err(|e| e.to_string())?)?;
    let mut log = Log(std::io::BufWriter::new(std::fs::File::create(&log_file).map_err(|e| format!("{}: {e}", log_file.display()))?));
    let (Some(first), Some(last)) = (day.first().map(|d| d.0), day.last().map(|d| d.0)) else {
        return Err("no events".into());
    };
    let image = Image::from_file(&board.join("slot-a.json"))?;
    log.line(json!({"at": clock(first), "kind": "boot", "version": image.version, "slot": "a"}))?;
    let latch = || FileLatch { path: board.join("latch") };
    let (mut device, actions) = Device::start(limits.clone(), latch(), first);
    let mut held = Held { kept: 0, command_ids: 0, alarm: false };
    let mut link_up = true;
    carry_out(&mut device, &mut log, first, actions, &mut held)?;
    let mut next = 0;
    for t in first..=last {
        while next < day.len() && day[next].0 == t {
            let ev = day[next].1.clone();
            next += 1;
            let event = match ev {
                Ev::Reading { celsius } => {
                    let read = image.read_temperature(celsius);
                    if !link_up {
                        held.kept += 1;
                    }
                    let free = memory::free_bytes(&image, held.kept, held.command_ids, held.alarm);
                    log.line(json!({"at": clock(t), "kind": "reading", "celsius": read, "version": image.version, "free_bytes": free, "sent": link_up}))?;
                    Event::Reading { at: t, taken_at: t, celsius: read }
                }
                Ev::Door { open } => Event::Door { at: t, open },
                Ev::Button { .. } => Event::StopButton { at: t },
                Ev::Reset { by, on_site } => Event::Reset { at: t, on_site, by },
                Ev::Command { id, actuator, value } => {
                    held.command_ids += 1;
                    let (Some(p), Some(v)) = (part(&actuator), setting(&value)) else {
                        log.line(json!({"at": clock(t), "kind": "refused", "command": id, "reason": format!("unknown {actuator} {value}")}))?;
                        continue;
                    };
                    Event::Command { at: t, id, part: p, value: v }
                }
                Ev::Link { up } => {
                    if up && !link_up {
                        log.line(json!({"at": clock(t), "kind": "link", "up": true, "sent_kept": held.kept}))?;
                        held.kept = 0;
                    } else if !up {
                        log.line(json!({"at": clock(t), "kind": "link", "up": false}))?;
                    }
                    link_up = up;
                    continue;
                }
                Ev::Restart => {
                    log.line(json!({"at": clock(t), "kind": "restart", "why": "power"}))?;
                    log.line(json!({"at": clock(t), "kind": "boot", "version": image.version, "slot": "a"}))?;
                    let (d, actions) = Device::start(limits.clone(), latch(), t);
                    device = d;
                    held.command_ids = 0;
                    carry_out(&mut device, &mut log, t, actions, &mut held)?;
                    continue;
                }
            };
            let actions = device.handle(&event);
            carry_out(&mut device, &mut log, t, actions, &mut held)?;
        }
        let actions = device.handle(&Event::Tick { at: t });
        carry_out(&mut device, &mut log, t, actions, &mut held)?;
    }
    log.0.flush().map_err(|e| e.to_string())
}

fn carry_out(device: &mut Device<FileLatch>, log: &mut Log, t: u32, actions: Vec<Action>, held: &mut Held) -> Result<(), String> {
    let at = clock(t);
    for action in actions {
        match action {
            Action::Set { part, value, reason } => {
                if part == Part::Buzzer {
                    held.alarm = value != Setting::Off;
                }
                log.line(json!({"at": at, "kind": "action", "actuator": part.name(), "value": value.name(), "reason": reason}))?;
                device.handle(&Event::Measured { at: t, part, value });
            }
            Action::Refuse { id, reason } => log.line(json!({"at": at, "kind": "refused", "command": id, "reason": reason}))?,
            Action::Fault { reason } => log.line(json!({"at": at, "kind": "fault", "reason": reason}))?,
            Action::Report { text } => log.line(json!({"at": at, "kind": "report", "text": text}))?,
            Action::SaveLatch { latched } => log.line(json!({"at": at, "kind": "saved", "latched": latched}))?,
        }
    }
    Ok(())
}
