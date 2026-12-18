//! Lab 43, Task 5: the signed resume (43.3). A latched stop clears only with a resume signed by a named person's own
//! key, for this device and this action, with a fresh random value and an expiry at most 2 minutes ahead. The device
//! keeps its own resume list and checks all of it here, whatever the gate and the twin said before.
//! Hardware-free like the rest of the library: the list's text and the time come in from the board.
use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use ring::signature::{ED25519, UnparsedPublicKey};
use serde::Deserialize;

/// The longest a resume may live, from the time it was signed to its expiry.
const MAX_LIFE_S: u32 = 120;
/// How far ahead of the device's clock a phone's clock may be.
const SKEW_S: u32 = 30;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ListFile {
    device: String,
    resume_list: Vec<Entry>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Entry {
    person: String,
    #[allow(dead_code)]
    name: String,
    public_key: String,
}

/// What a person's phone signed: `scripts/phone.mjs` writes it as JSON, which this reads as YAML (JSON is YAML).
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Resume {
    #[serde(rename = "type")]
    kind: String,
    device: String,
    action: String,
    nonce: String,
    issued_at: String,
    expires_at: String,
    by: String,
}

/// Who may clear this device's stop, with each person's Ed25519 public key.
#[derive(Clone, Debug, PartialEq)]
pub struct ResumeList {
    pub device: String,
    people: Vec<(String, Vec<u8>)>,
}

impl ResumeList {
    /// No one: every resume is refused. A device with no list can still be reset on site by a named person.
    pub fn empty(device: &str) -> ResumeList {
        ResumeList { device: device.to_string(), people: Vec::new() }
    }

    /// Read the list's text (fixtures/keys/resume-list.yaml). Each key is base64 SubjectPublicKeyInfo, Ed25519.
    pub fn from_yaml(text: &str) -> Result<ResumeList, String> {
        let f: ListFile = serde_yaml_ng::from_str(text).map_err(|e| format!("the resume list does not load: {e}"))?;
        let mut people = Vec::new();
        for e in f.resume_list {
            let spki = STANDARD.decode(e.public_key.trim()).map_err(|_| format!("the resume list: {}'s key is not base64", e.person))?;
            // An Ed25519 SubjectPublicKeyInfo is 44 bytes: 12 of header, then the 32-byte key.
            if spki.len() != 44 {
                return Err(format!("the resume list: {}'s key is not an Ed25519 public key", e.person));
            }
            people.push((e.person, spki[12..].to_vec()));
        }
        Ok(ResumeList { device: f.device, people })
    }

    pub fn names(&self) -> Vec<&str> {
        self.people.iter().map(|(p, _)| p.as_str()).collect()
    }

    /// Check one resume at `at` (seconds on the device's clock). Returns who signed it and its random value, or why not.
    pub fn check(&self, at: u32, by: &str, payload: &str, signature: &str, seen: &[String]) -> Result<(String, String), String> {
        let Some((person, key)) = self.people.iter().find(|(p, _)| p == by) else {
            return Err(format!("{by} is not on this device's resume list ({})", self.names().join(", ")));
        };
        let sig = URL_SAFE_NO_PAD.decode(signature.trim()).map_err(|_| "a resume with no signature, or one that isn't base64url".to_string())?;
        UnparsedPublicKey::new(&ED25519, key)
            .verify(payload.as_bytes(), &sig)
            .map_err(|_| format!("the signature is not {person}'s"))?;
        let r: Resume = serde_yaml_ng::from_str(payload).map_err(|e| format!("the signed resume does not read: {e}"))?;
        if r.kind != "resume" || r.action != "clear_stop" {
            return Err(format!("signed for {} {}, not a resume that clears the stop", r.kind, r.action));
        }
        if r.by != *person {
            return Err(format!("signed by {person} but names {}", r.by));
        }
        if r.device != self.device {
            return Err(format!("for {}, not this device ({})", r.device, self.device));
        }
        let (issued, expires) = (seconds(&r.issued_at)?, seconds(&r.expires_at)?);
        if expires <= issued || expires - issued > MAX_LIFE_S {
            return Err(format!("a resume lives at most {MAX_LIFE_S} s; this one runs {} to {}", clock(issued), clock(expires)));
        }
        if at > expires {
            return Err(format!("expired at {}; it is {}", clock(expires), clock(at)));
        }
        if issued > at + SKEW_S {
            return Err(format!("signed at {}, ahead of the device's clock ({})", clock(issued), clock(at)));
        }
        if seen.iter().any(|n| *n == r.nonce) {
            return Err("this resume was used before: a replay".into());
        }
        Ok((person.clone(), r.nonce))
    }
}

/// "2027-06-09T16:05:00+05:00" -> seconds since midnight, the device's clock in this lab.
fn seconds(at: &str) -> Result<u32, String> {
    let hms = at.get(11..19).ok_or_else(|| format!("not a time: {at:?}"))?;
    let p: Vec<u32> = hms.split(':').map(|x| x.parse::<u32>().map_err(|_| format!("not a time: {at:?}"))).collect::<Result<_, _>>()?;
    match p.as_slice() {
        [h, m, s] => Ok(h * 3600 + m * 60 + s),
        _ => Err(format!("not a time: {at:?}")),
    }
}

fn clock(t: u32) -> String {
    format!("{:02}:{:02}:{:02}", t / 3600, t / 60 % 60, t % 60)
}

#[cfg(test)]
mod tests {
    use super::*;
    use ring::rand::SystemRandom;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    // Keys made in the test, never written anywhere.
    fn person() -> Ed25519KeyPair {
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&SystemRandom::new()).unwrap();
        Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap()
    }
    fn spki(k: &Ed25519KeyPair) -> String {
        let mut der = vec![0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];
        der.extend_from_slice(k.public_key().as_ref());
        STANDARD.encode(der)
    }
    fn list(k: &Ed25519KeyPair) -> ResumeList {
        ResumeList::from_yaml(&format!("device: cold-room-1\nresume_list:\n  - {{ person: kamran, name: \"Kamran\", public_key: \"{}\" }}\n", spki(k))).unwrap()
    }
    fn signed(k: &Ed25519KeyPair, by: &str, device: &str, nonce: &str, issued: &str, expires: &str) -> (String, String) {
        let p = format!(r#"{{"type":"resume","device":"{device}","action":"clear_stop","nonce":"{nonce}","issued_at":"2027-06-09T{issued}+05:00","expires_at":"2027-06-09T{expires}+05:00","by":"{by}"}}"#);
        let s = URL_SAFE_NO_PAD.encode(k.sign(p.as_bytes()).as_ref());
        (p, s)
    }
    const AT: u32 = 16 * 3600 + 5 * 60;

    #[test]
    fn kamrans_resume_passes_once() {
        let k = person();
        let l = list(&k);
        let (p, s) = signed(&k, "kamran", "cold-room-1", "n1", "16:05:00", "16:07:00");
        let (who, nonce) = l.check(AT, "kamran", &p, &s, &[]).unwrap();
        assert_eq!((who.as_str(), nonce.as_str()), ("kamran", "n1"));
        assert!(l.check(AT, "kamran", &p, &s, &[nonce]).unwrap_err().contains("replay"));
    }

    #[test]
    fn the_bad_ones_are_refused() {
        let (k, stranger) = (person(), person());
        let l = list(&k);
        let (p, s) = signed(&stranger, "kamran", "cold-room-1", "n2", "16:05:00", "16:07:00");
        assert!(l.check(AT, "kamran", &p, &s, &[]).unwrap_err().contains("not kamran's"));
        let (p, s) = signed(&stranger, "stranger", "cold-room-1", "n3", "16:05:00", "16:07:00");
        assert!(l.check(AT, "stranger", &p, &s, &[]).unwrap_err().contains("not on this device's resume list"));
        let (p, s) = signed(&k, "kamran", "cold-room-1", "n4", "16:01:00", "16:03:00");
        assert!(l.check(AT, "kamran", &p, &s, &[]).unwrap_err().contains("expired"));
        let (p, s) = signed(&k, "kamran", "cold-room-2", "n5", "16:05:00", "16:07:00");
        assert!(l.check(AT, "kamran", &p, &s, &[]).unwrap_err().contains("not this device"));
        let (p, s) = signed(&k, "kamran", "cold-room-1", "n6", "16:05:00", "16:15:00");
        assert!(l.check(AT, "kamran", &p, &s, &[]).unwrap_err().contains("at most 120 s"));
        let (p, _) = signed(&k, "kamran", "cold-room-1", "n7", "16:05:00", "16:07:00");
        assert!(l.check(AT, "kamran", &p, "", &[]).is_err());
    }
}
