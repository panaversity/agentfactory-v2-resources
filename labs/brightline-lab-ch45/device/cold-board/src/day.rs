//! A day's events for the cold-room board: one JSON object a line, each with `at` (an ISO time, or HH:MM:SS) and
//! `type`. Translation only: nothing is decided here. Types the board doesn't know are not for it, and are skipped.
//!   reading  { celsius }        what the sensor measures, in °C: the firmware reads it its own way (image.rs)
//!   door     { open }           button { button, by }        reset { by, on_site }
//!   command  { id, actuator, value }                          link { up }: the board's link to the gateway
//!   restart  {}                 the board loses power for a moment, or is restarted
use serde_json::Value;

#[derive(Clone, Debug, PartialEq)]
pub enum Ev {
    Reading { celsius: f64 },
    Door { open: bool },
    Button { by: String },
    Reset { by: String, on_site: bool },
    Command { id: String, actuator: String, value: String },
    Link { up: bool },
    Restart,
}

/// "2027-06-10T18:02:00+05:00" or "18:02:00" -> seconds since midnight on the board's clock.
pub fn seconds(at: &str) -> Result<u32, String> {
    let hms = if at.len() >= 19 { &at[11..19] } else { at };
    let p: Vec<u32> = hms.split(':').map(|x| x.parse().map_err(|_| format!("bad time {at:?}"))).collect::<Result<_, _>>()?;
    match p[..] {
        [h, m, s] => Ok(h * 3600 + m * 60 + s),
        [h, m] => Ok(h * 3600 + m * 60),
        _ => Err(format!("bad time {at:?}")),
    }
}

pub fn clock(t: u32) -> String {
    format!("{:02}:{:02}:{:02}", t / 3600, t / 60 % 60, t % 60)
}

/// Read a file of events, in time order (a stable sort: same-second events keep the file's order).
pub fn read(text: &str) -> Result<Vec<(u32, Ev)>, String> {
    let mut out = Vec::new();
    for (n, l) in text.lines().enumerate().filter(|(_, l)| !l.trim().is_empty()) {
        let v: Value = serde_json::from_str(l).map_err(|e| format!("line {}: {e}", n + 1))?;
        let at = seconds(v["at"].as_str().ok_or_else(|| format!("line {}: no time", n + 1))?)?;
        let s = |k: &str| v[k].as_str().map(str::to_string).ok_or_else(|| format!("line {}: no {k:?}", n + 1));
        let ev = match v["type"].as_str().unwrap_or("") {
            "reading" => Ev::Reading { celsius: v["celsius"].as_f64().ok_or_else(|| format!("line {}: a reading without celsius", n + 1))? },
            "door" => Ev::Door { open: v["open"].as_bool().unwrap_or(false) },
            "button" => Ev::Button { by: v["by"].as_str().unwrap_or("").to_string() },
            "reset" => Ev::Reset { by: v["by"].as_str().unwrap_or("").to_string(), on_site: v["on_site"].as_bool().unwrap_or(false) },
            "command" => Ev::Command { id: s("id")?, actuator: s("actuator")?, value: s("value")? },
            "link" => Ev::Link { up: v["up"].as_bool().unwrap_or(true) },
            "restart" => Ev::Restart,
            _ => continue,
        };
        out.push((at, ev));
    }
    out.sort_by_key(|(t, _)| *t);
    Ok(out)
}
