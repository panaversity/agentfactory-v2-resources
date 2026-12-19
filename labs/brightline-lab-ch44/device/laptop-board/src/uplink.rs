//! Lab 42: the board's side of the link. It numbers every message, stamps it with the device's time of day and its
//! monotonic clock, keeps readings while the link is down, sends them oldest first when it is back, pings every 20
//! seconds, and waits longer after each refused try. The link itself (TLS, the certificate check, the key) is
//! device/link's; the rules are device/rules'. Nothing here decides what the cold room does.
use crate::clock;
use link::{Link, PING};
use rules::{Event, State};
use serde_json::{Value, json};
use std::collections::VecDeque;
use std::path::Path;

pub type Log<'a> = &'a mut dyn FnMut(Value) -> Result<(), String>;

const PING_EVERY_S: u32 = 20;
const LONGEST_WAIT_S: u32 = 60;
/// Three hours of readings at one a minute, about 21 KB at 120 bytes each. When full, the oldest goes first.
const KEEP_AT_MOST: usize = 180;
const DAY_S: i64 = 86_400;

pub struct Uplink {
    link: Link,
    twin: String,
    seq: u64,
    date: String,
    offset: String,
    mono_base: i64,
    skew: i64,
    kept: VecDeque<Value>,
    router_on: bool,
    next_try: u32,
    wait: u32,
    last_ping: u32,
    last_state: Option<Value>,
}

impl Uplink {
    pub fn new(url: &str, key: &Path, ca: Option<&Path>, skew: i64) -> Result<Uplink, String> {
        let read = |p: &Path| std::fs::read_to_string(p).map_err(|e| format!("{}: {e}", p.display()));
        let ca = match ca {
            Some(p) => Some(read(p)?),
            None => None,
        };
        Ok(Uplink {
            link: Link::new(url, &read(key)?, ca.as_deref())?,
            twin: url.to_string(),
            seq: 0,
            date: String::new(),
            offset: String::new(),
            mono_base: 0,
            skew,
            kept: VecDeque::new(),
            router_on: true,
            next_try: 0,
            wait: 1,
            last_ping: 0,
            last_state: None,
        })
    }

    pub fn twin(&self) -> &str {
        &self.twin
    }

    /// The day's date and offset, and where the device's monotonic clock stood, from the fixture's lines.
    pub fn clock(&mut self, events: &[(u32, &Value)]) {
        if let Some((t, v)) = events.first() {
            let at = v["at"].as_str().unwrap_or_default();
            self.date = at.get(..11).unwrap_or_default().to_string();
            self.offset = at.get(19..).unwrap_or_default().to_string();
            self.mono_base = -(*t as i64) * 1000;
            self.next_try = *t;
            self.last_ping = *t;
        }
        if let Some((t, v)) = events.iter().find(|(_, v)| v["mono_ms"].is_i64()) {
            self.mono_base = v["mono_ms"].as_i64().unwrap_or_default() - (*t as i64) * 1000;
        }
    }

    /// The device's time of day. `--clock-skew-s` moves it; nothing moves the monotonic clock.
    fn taken_at(&self, t: u32) -> String {
        let s = (t as i64 + self.skew).rem_euclid(DAY_S) as u32;
        format!("{}{}{}", self.date, clock(s), self.offset)
    }

    fn mono(&self, t: u32) -> i64 {
        self.mono_base + t as i64 * 1000
    }

    fn envelope(&mut self, kind: &str, t: u32, body: Value) -> Value {
        self.seq += 1;
        json!({"type": kind, "seq": self.seq, "taken_at": self.taken_at(t), "mono_ms": self.mono(t), "body": body})
    }

    /// Each second: open the link when it is time to try, or ping it.
    pub fn service(&mut self, t: u32, log: Log) -> Result<(), String> {
        if self.link.is_open() {
            if t >= self.last_ping + PING_EVERY_S {
                self.last_ping = t;
                match self.link.send(PING) {
                    Ok(()) => self.poll(t, log)?,
                    Err(e) => self.lost(t, e, log)?,
                }
            }
            return Ok(());
        }
        if !self.router_on || t < self.next_try {
            return Ok(());
        }
        let (seq, taken, mono) = (self.seq + 1, self.taken_at(t), self.mono(t));
        let hello = |signature: String| json!({"type": "hello", "seq": seq, "taken_at": taken, "mono_ms": mono, "body": {"signature": signature}}).to_string();
        match self.link.open(hello) {
            Ok(_) => {
                self.seq = seq;
                self.wait = 1;
                self.last_ping = t;
                self.last_state = None;
                // What was kept, oldest first, in one message: each reading keeps its own seq, time and monotonic time.
                let readings: Vec<Value> = self.kept.drain(..).collect();
                let n = readings.len();
                let backlog = self.envelope("backlog", t, json!({ "readings": readings }));
                log(json!({"at": clock(t), "kind": "link_open", "twin": self.twin, "kept": n}))?;
                if let Err(e) = self.link.send(&backlog.to_string()) {
                    self.kept = backlog["body"]["readings"].as_array().cloned().unwrap_or_default().into();
                    self.lost(t, e, log)?;
                }
            }
            Err(reason) => {
                log(json!({"at": clock(t), "kind": "link_refused", "reason": reason, "next_try_s": self.wait}))?;
                self.next_try = t + self.wait;
                self.wait = (self.wait * 2).min(LONGEST_WAIT_S);
            }
        }
        Ok(())
    }

    /// After the rules handled a fixture event: send the reading (or keep it), and say when the state changed.
    pub fn report(&mut self, t: u32, event: &Event, s: &State, log: Log) -> Result<(), String> {
        let state = json!({
            "door": if s.door_open_since.is_some() { "open" } else { "shut" },
            "compressor": s.compressor.commanded.name(),
            "fan": s.fan.commanded.name(),
            "stop": if s.latched { "latched" } else { "clear" },
        });
        if let Event::Reading { celsius, .. } = event {
            let mut body = state.clone();
            body["temp_c"] = json!(celsius);
            let m = self.envelope("reading", t, body);
            self.last_state = Some(state);
            return self.send_or_keep(t, m, log);
        }
        if self.link.is_open() && self.last_state.as_ref() != Some(&state) {
            let m = self.envelope("state", t, state.clone());
            self.last_state = Some(state);
            if let Err(e) = self.link.send(&m.to_string()) {
                self.lost(t, e, log)?; // the next reading carries the state
            }
        }
        Ok(())
    }

    fn send_or_keep(&mut self, t: u32, m: Value, log: Log) -> Result<(), String> {
        if self.link.is_open() {
            match self.link.send(&m.to_string()) {
                Ok(()) => return Ok(()),
                Err(e) => self.lost(t, e, log)?,
            }
        }
        if self.kept.len() >= KEEP_AT_MOST {
            let old = self.kept.pop_front();
            log(json!({"at": clock(t), "kind": "dropped", "text": format!("the store is full: dropped the reading taken at {}", old.map(|o| o["taken_at"].clone()).unwrap_or_default())}))?;
        }
        self.kept.push_back(m);
        Ok(())
    }

    /// The router's power, from the fixture. Off: the link is gone at once. On: try again now.
    pub fn router(&mut self, t: u32, on: bool, log: Log) -> Result<(), String> {
        self.router_on = on;
        if on {
            self.next_try = t;
            self.wait = 1;
            return self.service(t, log);
        }
        if self.link.is_open() {
            self.link.cut();
            log(json!({"at": clock(t), "kind": "link_lost", "reason": "the router lost power"}))?;
        }
        Ok(())
    }

    fn lost(&mut self, t: u32, reason: String, log: Log) -> Result<(), String> {
        log(json!({"at": clock(t), "kind": "link_lost", "reason": reason}))?;
        self.next_try = t + 1;
        self.wait = 2;
        Ok(())
    }

    /// What the twin sent. Commands are Lab 43's to carry out; the device checks each one's expiry on its own clock.
    fn poll(&mut self, t: u32, log: Log) -> Result<(), String> {
        match self.link.poll() {
            Err(e) => self.lost(t, e, log),
            Ok(messages) => {
                for text in messages {
                    let v: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
                    let kind = v["type"].as_str().unwrap_or("unknown").to_string();
                    let id = v["body"]["id"].as_str().unwrap_or_default().to_string();
                    log(json!({"at": clock(t), "kind": "from_twin", "type": kind, "text": id}))?;
                    if let Some(until) = v["body"]["expires_mono_ms"].as_i64().filter(|_| kind == "command") {
                        if self.mono(t) >= until {
                            log(json!({"at": clock(t), "kind": "refused", "command": id, "reason": "expired on the device's monotonic clock"}))?;
                        }
                    }
                }
                Ok(())
            }
        }
    }

    /// The end of the run: read what is waiting, then close the link properly.
    pub fn finish(&mut self, t: u32, log: Log) -> Result<(), String> {
        if self.link.is_open() {
            self.poll(t, log)?;
            self.link.close();
        }
        if !self.kept.is_empty() {
            log(json!({"at": clock(t), "kind": "unsent", "text": format!("{} readings never reached the twin", self.kept.len())}))?;
        }
        Ok(())
    }
}
