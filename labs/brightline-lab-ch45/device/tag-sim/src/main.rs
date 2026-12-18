//! The dry store's tags (Lab 45). Reads the `ble` lines of a day's fixture and writes what each tag broadcasts: its
//! reading, a counter and a short code, an HMAC-SHA256 made with the tag's own key and cut to 8 bytes (16 hex digits).
//!
//!   tag-sim --fixture FILE --keys DIR --out FILE [--from TIME] [--until TIME]
//!
//! The code is made over `tag|at|celsius|battery_pct|seq`, with the celsius to one decimal place, for example
//! `dry-tag-07|2027-06-10T18:03:20+05:00|23.6|71|1084`. A key is 32 random bytes in hex, in DIR/<tag>.key; a tag
//! whose key isn't there gets a new one. The folder must be outside the lab folder: the kit uses a temporary one.
use ring::hmac;
use ring::rand::{SecureRandom, SystemRandom};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

const USAGE: &str = "usage: tag-sim --fixture FILE --keys DIR --out FILE [--from TIME] [--until TIME]";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned();
    let (Some(fixture), Some(keys), Some(out)) = (opt("--fixture"), opt("--keys"), opt("--out")) else {
        eprintln!("{USAGE}");
        return ExitCode::from(2);
    };
    match run(Path::new(&fixture), Path::new(&keys), Path::new(&out), opt("--from"), opt("--until")) {
        Ok(n) => {
            println!("tag-sim: {n} broadcasts written to {out}");
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("tag-sim: {e}");
            ExitCode::FAILURE
        }
    }
}

/// "06:05" or "06:05:20" or a full ISO time -> comparable with the fixture's `at`.
fn bound(t: Option<String>, day: &str) -> Option<String> {
    t.map(|t| if t.len() <= 8 { format!("{day}T{t}{}+05:00", if t.len() == 5 { ":00" } else { "" }) } else { t })
}

fn lab_folder() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn key_for(dir: &Path, tag: &str, keys: &mut HashMap<String, hmac::Key>) -> Result<hmac::Key, String> {
    if let Some(k) = keys.get(tag) {
        return Ok(k.clone());
    }
    let file = dir.join(format!("{tag}.key"));
    let bytes = match std::fs::read_to_string(&file) {
        Ok(hex) => decode(hex.trim()).ok_or_else(|| format!("{} is not 64 hex digits", file.display()))?,
        Err(_) => {
            let mut b = [0u8; 32];
            SystemRandom::new().fill(&mut b).map_err(|_| "no random numbers on this machine".to_string())?;
            std::fs::write(&file, encode(&b) + "\n").map_err(|e| format!("{}: {e}", file.display()))?;
            b.to_vec()
        }
    };
    let k = hmac::Key::new(hmac::HMAC_SHA256, &bytes);
    keys.insert(tag.to_string(), k.clone());
    Ok(k)
}

fn run(fixture: &Path, dir: &Path, out: &Path, from: Option<String>, until: Option<String>) -> Result<usize, String> {
    std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    let (lab, keys_dir) = (lab_folder().canonicalize().map_err(|e| e.to_string())?, dir.canonicalize().map_err(|e| e.to_string())?);
    if keys_dir.starts_with(&lab) {
        return Err(format!("{} is inside the lab folder: keep the tags' keys outside it", dir.display()));
    }
    let text = std::fs::read_to_string(fixture).map_err(|e| format!("{}: {e}", fixture.display()))?;
    let mut keys = HashMap::new();
    let mut seq: HashMap<String, u64> = HashMap::new();
    let mut lines = Vec::new();
    let mut day = String::new();
    for (n, l) in text.lines().enumerate().filter(|(_, l)| !l.trim().is_empty()) {
        let v: Value = serde_json::from_str(l).map_err(|e| format!("{} line {}: {e}", fixture.display(), n + 1))?;
        let at = v["at"].as_str().unwrap_or_default().to_string();
        if day.is_empty() {
            day = at.get(..10).unwrap_or_default().to_string();
        }
        if v["type"] != "ble" {
            continue;
        }
        let tag = v["tag"].as_str().ok_or("a ble line without a tag")?.to_string();
        // The counter runs all day, so it is the same whatever window is asked for.
        let s = seq.entry(tag.clone()).or_insert(0);
        *s += 1;
        let (lo, hi) = (bound(from.clone(), &day), bound(until.clone(), &day));
        if lo.as_ref().is_some_and(|lo| at < *lo) || hi.as_ref().is_some_and(|hi| at >= *hi) {
            continue;
        }
        let celsius = v["celsius"].as_f64().ok_or("a ble line without celsius")?;
        let battery = v["battery_pct"].as_u64().ok_or("a ble line without battery_pct")?;
        let message = format!("{tag}|{at}|{celsius:.1}|{battery}|{s}");
        let code = hmac::sign(&key_for(dir, &tag, &mut keys)?, message.as_bytes());
        lines.push(json!({"at": at, "tag": tag, "celsius": celsius, "battery_pct": battery, "fw": v["fw"], "seq": *s, "code": encode(&code.as_ref()[..8])}).to_string());
    }
    let mut f = std::fs::File::create(out).map_err(|e| format!("{}: {e}", out.display()))?;
    for l in &lines {
        writeln!(f, "{l}").map_err(|e| e.to_string())?;
    }
    Ok(lines.len())
}

fn encode(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn decode(h: &str) -> Option<Vec<u8>> {
    if h.len() != 64 {
        return None;
    }
    (0..32).map(|i| u8::from_str_radix(&h[i * 2..i * 2 + 2], 16).ok()).collect()
}
