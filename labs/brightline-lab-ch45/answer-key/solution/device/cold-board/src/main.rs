//! The cold-room board, simulated (Lab 45). The board is a folder standing in for the chip's flash.
//!
//!   cold-board --board DIR flash --image FILE --device NAME [--role test|production] [--trust FILE]
//!   cold-board --board DIR install --image FILE [--sig FILE]
//!   cold-board --board DIR run --events FILE --log FILE [--from TIME]
//!   cold-board --board DIR status
//!   cold-board budgets --events FILE --faults FILE --limits FILE --image FILE
//!
//! `flash` is the factory, by cable: slot a, the board's role and its trust list. `install` is an update over the air:
//! signed with a key the board trusts, newer than what it runs, into the other slot (Task 4). `run` starts the board
//! (the bootloader picks the slot) and runs it on a day's events; a version on trial runs its health check on its
//! first reading and marks itself good only if every check passes; otherwise, or if the board restarts first, the
//! bootloader starts the good version again (Task 5). `budgets` measures the board over the reference day with the
//! six faults, and exits 1 if a budget is broken (Task 6). Every command that answers prints one JSON line.
mod boot;
mod budgets;
mod day;
mod health;
#[allow(dead_code)] // the simulation offers more than the board uses
mod image;
mod latch;
#[allow(dead_code)]
mod memory;
mod trust;

use boot::Board;
use day::{Ev, clock};
use image::Image;
use latch::FileLatch;
use rules::{Action, Device, Event, Limits, Part, Setting};
use serde_json::{Value, json};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

const USAGE: &str = "usage: cold-board --board DIR (flash --image FILE --device NAME [--role test|production] [--trust FILE] \
| install --image FILE [--sig FILE] | run --events FILE --log FILE [--from TIME] | status) | cold-board budgets --events FILE --faults FILE --limits FILE --image FILE";

pub fn lab_path(rel: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").join(rel)
}

pub fn limits() -> Result<Limits, String> {
    Limits::from_reference_yaml(&std::fs::read_to_string(lab_path("device/cold-room.reference.yaml")).map_err(|e| e.to_string())?)
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let command = args.iter().find(|a| ["flash", "install", "run", "status", "budgets"].contains(&a.as_str())).cloned().unwrap_or_default();
    if command == "budgets" {
        return match budgets::run(opt("--events"), opt("--faults"), opt("--limits"), opt("--image")) {
            Ok(true) => ExitCode::SUCCESS,
            Ok(false) => ExitCode::FAILURE,
            Err(e) => {
                eprintln!("cold-board budgets: {e}");
                ExitCode::from(2)
            }
        };
    }
    let Some(board) = opt("--board").map(PathBuf::from) else {
        eprintln!("{USAGE}");
        return ExitCode::from(2);
    };
    let result = match command.as_str() {
        "flash" => flash(&board, opt("--image"), opt("--device"), opt("--role"), opt("--trust")),
        "install" => install(&board, opt("--image"), opt("--sig")),
        "run" => run(&board, opt("--events"), opt("--log"), opt("--from")),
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

fn settings(board: &Path) -> Result<Value, String> {
    let text = std::fs::read_to_string(board.join("board.json")).map_err(|e| format!("board.json: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("board.json: {e}"))
}

fn flash(board: &Path, image: Option<String>, device: Option<String>, role: Option<String>, trust: Option<String>) -> Result<(), String> {
    let img = Image::from_file(&need(image, "--image")?)?;
    let role = role.unwrap_or_else(|| "test".into());
    if role != "test" && role != "production" {
        return Err(format!("--role is test or production, not {role}"));
    }
    let trust = match trust {
        Some(t) => std::fs::read_to_string(&t).map_err(|e| format!("{t}: {e}"))?,
        None => "keys: []\n".into(),
    };
    trust::keys(&trust)?;
    Board::factory(board, &img)?;
    let device = device.unwrap_or_else(|| "cold-room-1".into());
    boot::write_atomic(&board.join("board.json"), (serde_json::to_string_pretty(&json!({"device": device, "role": role, "trust": trust})).unwrap() + "\n").as_bytes())?;
    println!("{}", json!({"flashed": true, "slot": "a", "version": img.version, "role": role}));
    Ok(())
}

/// Task 4: an update is installed only if it is signed with a key the board trusts and newer than what it runs.
/// A refusal is an answer, not an error: it prints why, and exits 0.
fn install(board: &Path, image: Option<String>, sig: Option<String>) -> Result<(), String> {
    let path = need(image, "--image")?;
    let bytes = std::fs::read(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    let refuse = |reason: String| {
        println!("{}", json!({"installed": false, "reason": reason}));
        Ok(())
    };
    let s = settings(board)?;
    let keys = trust::keys(s["trust"].as_str().unwrap_or("keys: []"))?;
    let sig_text = match &sig {
        Some(f) => Some(std::fs::read_to_string(f).map_err(|e| format!("{f}: {e}"))?),
        None => None,
    };
    let key = match trust::check(&bytes, sig_text.as_deref(), &keys, s["role"].as_str().unwrap_or("test")) {
        Ok(k) => k,
        Err(why) => return refuse(why),
    };
    // Only now is the image read: nothing unsigned is even parsed past its signature.
    let img = match Image::from_bytes(&bytes) {
        Ok(i) => i,
        Err(e) => return refuse(e),
    };
    let mut b = Board::open(board)?;
    let running = b.slot(&b.boot.active)?;
    if img.board != running.board {
        return refuse(format!("an image for {}, not this board ({})", img.board, running.board));
    }
    if img.version() <= running.version() {
        let what = if img.version() == running.version() { "the version it runs already" } else { "older than the version it runs" };
        return refuse(format!("{} is {what} ({}): a board installs only a newer version", img.version, running.version));
    }
    let slot = b.stage(&img)?;
    println!("{}", json!({"installed": true, "slot": slot, "version": img.version, "signed_by": key}));
    Ok(())
}

fn status(board: &Path) -> Result<Value, String> {
    let b = Board::open(board)?;
    let v = |slot: &str| b.version_in(slot);
    Ok(json!({
        "running": v(&b.boot.active), "good": v(&b.boot.good), "pending": b.boot.pending.as_deref().and_then(v),
        "trial": b.boot.trial, "slots": {"a": v("a"), "b": v("b")},
    }))
}

pub struct Log(pub std::io::BufWriter<std::fs::File>);

impl Log {
    pub fn line(&mut self, v: Value) -> Result<(), String> {
        writeln!(self.0, "{v}").map_err(|e| e.to_string())
    }
}

pub fn part(name: &str) -> Option<Part> {
    match name {
        "compressor" => Some(Part::Compressor),
        "fan" => Some(Part::Fan),
        "buzzer" => Some(Part::Buzzer),
        _ => None,
    }
}

pub fn setting(name: &str) -> Option<Setting> {
    match name {
        "off" => Some(Setting::Off),
        "on" => Some(Setting::On),
        "full" => Some(Setting::Full),
        _ => None,
    }
}

/// What the board holds while it runs, for the memory the simulation says it has left.
pub struct Held {
    pub kept: usize,
    pub command_ids: usize,
    pub alarm: bool,
}

/// The bootloader: start the waiting image on trial, or, if the board restarted while a version was on trial, go
/// back to the good one. Returns the image to run.
fn boot(b: &mut Board, t: u32, log: &mut Log, restarted: bool) -> Result<Image, String> {
    if b.boot.trial {
        let from = b.slot(&b.boot.active)?.version;
        let why = if restarted { "restarted before its health check passed" } else { "started again before its health check passed" };
        rollback(b, t, log, &from, why)?;
    } else if let Some(slot) = b.boot.pending.take() {
        b.boot.active = slot;
        b.boot.trial = true;
        b.save()?;
    }
    let image = b.slot(&b.boot.active)?;
    log.line(json!({"at": clock(t), "kind": "boot", "version": image.version, "slot": b.boot.active, "trial": b.boot.trial}))?;
    Ok(image)
}

fn rollback(b: &mut Board, t: u32, log: &mut Log, from: &str, why: &str) -> Result<(), String> {
    b.boot.active = b.boot.good.clone();
    b.boot.trial = false;
    b.boot.pending = None;
    b.save()?;
    let to = b.slot(&b.boot.active)?.version;
    log.line(json!({"at": clock(t), "kind": "rollback", "from": from, "to": to, "reason": why}))
}

fn run(board: &Path, events: Option<String>, log: Option<String>, from: Option<String>) -> Result<(), String> {
    let events = need(events, "--events")?;
    let log_file = need(log, "--log")?;
    let day = day::read(&std::fs::read_to_string(&events).map_err(|e| format!("{}: {e}", events.display()))?)?;
    let limits = limits()?;
    let mut log = Log(std::io::BufWriter::new(std::fs::File::create(&log_file).map_err(|e| format!("{}: {e}", log_file.display()))?));
    let first = match from {
        Some(f) => day::seconds(&f)?,
        None => day.first().map(|d| d.0).ok_or("no events")?,
    };
    let last = day.last().map(|d| d.0).unwrap_or(first).max(first);
    let mut b = Board::open(board)?;
    let latch = || FileLatch { path: board.join("latch") };
    let mut image = boot(&mut b, first, &mut log, false)?;
    let (mut device, actions) = Device::start(limits.clone(), latch(), first);
    let mut held = Held { kept: 0, command_ids: 0, alarm: false };
    let mut link_up = true;
    carry_out(&mut device, &mut log, first, actions, &mut held)?;
    let mut next = day.iter().position(|(t, _)| *t >= first).unwrap_or(day.len());
    for t in first..=last {
        while next < day.len() && day[next].0 == t {
            let ev = day[next].1.clone();
            next += 1;
            let event = match ev {
                Ev::Reading { celsius } => {
                    let read = image.read_temperature(celsius);
                    if b.boot.trial {
                        // Task 5: the new version's health check, on its first reading, before anything uses it.
                        let h = health::check(&limits, &board.join("last.json"), read, link_up, &board.join("latch"));
                        log.line(json!({"at": clock(t), "kind": "health", "version": image.version, "passed": h.passed, "checks": h.checks, "reason": h.reason}))?;
                        if !h.passed {
                            let from = image.version.clone();
                            rollback(&mut b, t, &mut log, &from, &format!("health check: {}", h.reason))?;
                            image = boot(&mut b, t, &mut log, false)?;
                            let (d, actions) = Device::start(limits.clone(), latch(), t);
                            device = d;
                            carry_out(&mut device, &mut log, t, actions, &mut held)?;
                            continue;
                        }
                        b.boot.good = b.boot.active.clone();
                        b.boot.trial = false;
                        b.save()?;
                        log.line(json!({"at": clock(t), "kind": "good", "version": image.version}))?;
                    }
                    if !link_up {
                        held.kept += 1;
                    }
                    let free = memory::free_bytes(&image, held.kept, held.command_ids, held.alarm);
                    health::remember(&board.join("last.json"), t, read)?;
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
                    image = boot(&mut b, t, &mut log, true)?;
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

pub fn carry_out(device: &mut Device<FileLatch>, log: &mut Log, t: u32, actions: Vec<Action>, held: &mut Held) -> Result<usize, String> {
    let at = clock(t);
    let mut messages = 0;
    for action in actions {
        match action {
            Action::Set { part, value, reason } => {
                if part == Part::Buzzer {
                    held.alarm = value != Setting::Off;
                }
                log.line(json!({"at": at, "kind": "action", "actuator": part.name(), "value": value.name(), "reason": reason}))?;
                device.handle(&Event::Measured { at: t, part, value });
            }
            Action::Refuse { id, reason } => {
                messages += 1;
                log.line(json!({"at": at, "kind": "refused", "command": id, "reason": reason}))?
            }
            Action::Fault { reason } => {
                messages += 1;
                log.line(json!({"at": at, "kind": "fault", "reason": reason}))?
            }
            Action::Report { text } => {
                messages += 1;
                log.line(json!({"at": at, "kind": "report", "text": text}))?
            }
            Action::SaveLatch { latched } => log.line(json!({"at": at, "kind": "saved", "latched": latched}))?,
        }
    }
    Ok(messages)
}
