//! Task 6: the cold-room board's budgets (45.5), measured on the simulated board over the reference day with the six
//! faults of harness/cold-room-faults.yaml added, all at once, at their fixed times. One run: the day and the faults
//! are fixed, so the run is the same every time except the slowest rule, which is real time on this laptop.
//!   lowest free memory  the lowest the board's memory went, by the simulation's memory model (memory.rs)
//!   firmware size       the image's size against the 1.6 MB slot kept for each copy
//!   slowest rule        the longest device/rules took to answer one event, timed on this laptop
//!   messages a day      readings sent (kept ones too, when the link is back) and reports, faults and refusals,
//!                       counted over the day and scaled to 24 hours
//! Prints one JSON line, and returns false (exit 1) if a budget is broken, so CI fails the change.
use crate::day::{self, Ev};
use crate::image::Image;
use crate::latch::FileLatch;
use crate::memory;
use crate::{Held, Log, carry_out, limits, part, setting};
use rules::{Device, Event};
use serde_json::{Value, json};
use std::time::Instant;

fn need(v: Option<String>, what: &str) -> Result<String, String> {
    v.ok_or_else(|| format!("{what} is needed"))
}

/// The reference day with the six faults: their events added, and the readings a fault removes taken out.
fn day_with_faults(events: &str, faults: &Value) -> Result<(Vec<(u32, Ev)>, Vec<String>), String> {
    let mut text = std::fs::read_to_string(events).map_err(|e| format!("{events}: {e}"))?;
    let mut remove = Vec::new();
    let mut ids = Vec::new();
    for f in faults["faults"].as_array().ok_or("the faults file has no faults")? {
        ids.push(f["id"].as_str().unwrap_or("?").to_string());
        for e in f["events"].as_array().into_iter().flatten() {
            text.push('\n');
            text.push_str(&e.to_string());
        }
        if let Some(r) = f["remove_readings"].as_array() {
            let s = |i: usize| r.get(i).and_then(Value::as_str).ok_or("remove_readings needs two times").and_then(|x| day::seconds(x).map_err(|_| "bad time"));
            remove.push((s(0)?, s(1)?));
        }
    }
    let mut d = day::read(&text)?;
    d.retain(|(t, e)| !(matches!(e, Ev::Reading { .. }) && remove.iter().any(|(a, b)| t >= a && t < b)));
    Ok((d, ids))
}

pub fn run(events: Option<String>, faults: Option<String>, limits_file: Option<String>, image: Option<String>) -> Result<bool, String> {
    let (events, faults, limits_file, image) = (need(events, "--events")?, need(faults, "--faults")?, need(limits_file, "--limits")?, need(image, "--image")?);
    let fv: Value = serde_yaml_ng::from_str(&std::fs::read_to_string(&faults).map_err(|e| format!("{faults}: {e}"))?).map_err(|e| format!("{faults}: {e}"))?;
    let lv: Value = serde_yaml_ng::from_str(&std::fs::read_to_string(&limits_file).map_err(|e| format!("{limits_file}: {e}"))?).map_err(|e| format!("{limits_file}: {e}"))?;
    let limit = |k: &str| lv[k].as_f64().ok_or_else(|| format!("{limits_file} has no {k}"));
    let img = Image::from_file(std::path::Path::new(&image))?;
    let (day, ids) = day_with_faults(&events, &fv)?;
    let (first, last) = (day.first().ok_or("no events")?.0, day.last().ok_or("no events")?.0);

    // A board of its own, in a temporary folder: its latch, and a log nobody reads.
    let dir = std::env::temp_dir().join(format!("cold-board-budgets-{}", std::process::id()));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let latch = || FileLatch { path: dir.join("latch") };
    let _ = std::fs::remove_file(dir.join("latch"));
    let mut log = Log(std::io::BufWriter::new(std::fs::File::create(dir.join("log.jsonl")).map_err(|e| e.to_string())?));
    let rules_limits = limits()?;
    let (mut device, actions) = Device::start(rules_limits.clone(), latch(), first);
    let mut held = Held { kept: 0, command_ids: 0, alarm: false };
    let mut messages = carry_out(&mut device, &mut log, first, actions, &mut held)?;
    let mut lowest = memory::free_bytes(&img, 0, 0, false);
    let mut slowest = std::time::Duration::ZERO;
    let mut link_up = true;
    let mut next = 0;
    let mut timed = |device: &mut Device<FileLatch>, e: &Event| {
        let start = Instant::now();
        let a = device.handle(e);
        slowest = slowest.max(start.elapsed());
        a
    };
    for t in first..=last {
        while next < day.len() && day[next].0 == t {
            let ev = day[next].1.clone();
            next += 1;
            let event = match ev {
                Ev::Reading { celsius } => {
                    let read = img.read_temperature(celsius);
                    if link_up { messages += 1 } else { held.kept += 1 }
                    Event::Reading { at: t, taken_at: t, celsius: read }
                }
                Ev::Door { open } => Event::Door { at: t, open },
                Ev::Button { .. } => Event::StopButton { at: t },
                Ev::Reset { by, on_site } => Event::Reset { at: t, on_site, by },
                Ev::Command { id, actuator, value } => {
                    held.command_ids += 1;
                    match (part(&actuator), setting(&value)) {
                        (Some(p), Some(v)) => Event::Command { at: t, id, part: p, value: v },
                        _ => continue,
                    }
                }
                Ev::Link { up } => {
                    if up && !link_up {
                        messages += held.kept;
                        held.kept = 0;
                    }
                    link_up = up;
                    continue;
                }
                Ev::Restart => {
                    let (d, actions) = Device::start(rules_limits.clone(), latch(), t);
                    device = d;
                    held.command_ids = 0;
                    messages += carry_out(&mut device, &mut log, t, actions, &mut held)?;
                    continue;
                }
            };
            let actions = timed(&mut device, &event);
            messages += carry_out(&mut device, &mut log, t, actions, &mut held)?;
            lowest = lowest.min(memory::free_bytes(&img, held.kept, held.command_ids, held.alarm));
        }
        let actions = timed(&mut device, &Event::Tick { at: t });
        messages += carry_out(&mut device, &mut log, t, actions, &mut held)?;
        lowest = lowest.min(memory::free_bytes(&img, held.kept, held.command_ids, held.alarm));
    }
    let _ = std::fs::remove_dir_all(&dir);

    let span_h = (last - first) as f64 / 3600.0;
    let per_day = (messages as f64 * 24.0 / span_h).round();
    let kb = (lowest as f64 / 1024.0 * 10.0).round() / 10.0;
    let ms = (slowest.as_secs_f64() * 1000.0 * 1000.0).round() / 1000.0;
    let day_name = format!("{events}, {} to {} ({span_h:.1} h), with the six faults ({})", day::clock(first), day::clock(last), ids.join(", "));
    let budget = |name: &str, limit: f64, measured: f64, unit: &str, within: bool, how: String| {
        json!({"name": name, "limit": limit, "measured": measured, "unit": unit, "within": within, "how": how})
    };
    let budgets = vec![
        budget("lowest_free_memory", limit("lowest_free_memory_kb")?, kb, "KB", kb >= limit("lowest_free_memory_kb")?,
            format!("the lowest free memory over {day_name}, one run, by the simulated board's memory model (device/cold-board/src/memory.rs)")),
        budget("firmware_size", limit("firmware_slot_bytes")?, img.size_bytes as f64, "bytes", (img.size_bytes as f64) <= limit("firmware_slot_bytes")?,
            format!("{} {}'s size from its image, against the slot kept for each copy", img.board, img.version)),
        budget("slowest_rule", limit("slowest_rule_ms")?, ms, "ms", ms <= limit("slowest_rule_ms")?,
            format!("the longest device/rules took to answer one event, reading to action, timed on this laptop over {day_name}")),
        budget("messages_per_day", limit("messages_per_day")?, per_day, "messages", per_day <= limit("messages_per_day")?,
            format!("{messages} messages (readings sent, kept readings sent after the link cut, reports, faults and refusals) over {day_name}, scaled to 24 hours")),
    ];
    let passed = budgets.iter().all(|b| b["within"] == true);
    for b in &budgets {
        eprintln!("{} {}: {} {} (limit {})", if b["within"] == true { "ok  " } else { "FAIL" }, b["name"].as_str().unwrap(), b["measured"], b["unit"].as_str().unwrap(), b["limit"]);
    }
    println!("{}", json!({"board": img.board, "version": img.version, "faults": ids, "budgets": budgets, "passed": passed}));
    Ok(passed)
}
