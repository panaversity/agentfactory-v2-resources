//! kit42-server: the kit's stand-in twin, for Task 1 and for the device's side of Task 3. Not the twin you build.
//!
//!   kit42-server --cert FILE --key FILE --device-pub FILE --log FILE
//!
//! It listens on 127.0.0.1 on a free port and prints "listening <port>". For each connection it completes TLS with
//! the certificate you give it, accepts the WebSocket, sends a challenge (a fresh random value), checks the device's
//! signature of it against the device's public key, answers "welcome", answers each ping with a pong, and writes one
//! JSON line per event to the log: connection, tls_failed, upgrade, verified, bad_signature, message (the raw text,
//! for the kit to check), ping and closed. It checks nothing else: the kit reads the log and decides.
use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use ring::rand::{SecureRandom, SystemRandom};
use ring::signature::{ED25519, UnparsedPublicKey};
use rustls::pki_types::pem::PemObject;
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use rustls::{ServerConfig, ServerConnection, StreamOwned};
use serde_json::{Value, json};
use std::fs::File;
use std::io::Write;
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tungstenite::Message;

const PING: &str = r#"{"type":"ping"}"#;
const PONG: &str = r#"{"type":"pong"}"#;

struct Log(Mutex<File>);
impl Log {
    fn line(&self, v: Value) {
        let mut f = self.0.lock().unwrap();
        let _ = writeln!(f, "{v}");
        let _ = f.flush();
    }
}

fn arg(name: &str) -> Option<String> {
    let a: Vec<String> = std::env::args().collect();
    a.iter().position(|x| x == name).and_then(|i| a.get(i + 1)).cloned()
}

/// Seconds since 1970 -> "YYYY-MM-DDTHH:MM:SSZ" (the server's own time, for its messages' envelopes).
fn utc(secs: u64) -> String {
    let (days, rem) = ((secs / 86_400) as i64, secs % 86_400);
    // Howard Hinnant's civil-from-days.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", rem / 3600, rem / 60 % 60, rem % 60)
}

fn device_key(path: &str) -> Result<Vec<u8>, String> {
    let text = std::fs::read_to_string(path).map_err(|e| format!("{path}: {e}"))?;
    let b64: String = text.lines().filter(|l| !l.starts_with("-----")).collect();
    let der = STANDARD.decode(b64.trim()).map_err(|e| format!("{path}: {e}"))?;
    // An Ed25519 SubjectPublicKeyInfo is 44 bytes: a fixed 12-byte header, then the 32-byte key.
    if der.len() != 44 {
        return Err(format!("{path}: not an Ed25519 public key ({} bytes)", der.len()));
    }
    Ok(der[12..].to_vec())
}

fn main() {
    let need = |n: &str| arg(n).unwrap_or_else(|| {
        eprintln!("usage: kit42-server --cert FILE --key FILE --device-pub FILE --log FILE");
        std::process::exit(2)
    });
    let (cert, key, pubkey, log) = (need("--cert"), need("--key"), need("--device-pub"), need("--log"));
    let certs: Vec<CertificateDer<'static>> = CertificateDer::pem_file_iter(&cert)
        .and_then(|it| it.collect::<Result<_, _>>())
        .unwrap_or_else(|e| panic!("{cert}: {e:?}"));
    let key = PrivateKeyDer::from_pem_file(&key).unwrap_or_else(|e| panic!("{key}: {e:?}"));
    let config = Arc::new(ServerConfig::builder().with_no_client_auth().with_single_cert(certs, key).expect("certificate and key"));
    let device = Arc::new(device_key(&pubkey).unwrap_or_else(|e| panic!("{e}")));
    let log = Arc::new(Log(Mutex::new(File::create(&log).unwrap_or_else(|e| panic!("{log}: {e}")))));
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind 127.0.0.1");
    println!("listening {}", listener.local_addr().unwrap().port());
    std::io::stdout().flush().unwrap();
    let started = Instant::now();
    for (n, tcp) in listener.incoming().enumerate() {
        let Ok(tcp) = tcp else { continue };
        let (config, device, log) = (config.clone(), device.clone(), log.clone());
        std::thread::spawn(move || serve(n + 1, tcp, config, &device, &log, started));
    }
}

fn serve(conn: usize, tcp: TcpStream, config: Arc<ServerConfig>, device: &[u8], log: &Log, started: Instant) {
    log.line(json!({"event": "connection", "conn": conn}));
    let _ = tcp.set_read_timeout(Some(Duration::from_secs(30)));
    let mut tls = StreamOwned::new(ServerConnection::new(config).expect("server connection"), tcp);
    while tls.conn.is_handshaking() {
        if let Err(e) = tls.conn.complete_io(&mut tls.sock) {
            log.line(json!({"event": "tls_failed", "conn": conn, "error": e.to_string()}));
            return;
        }
    }
    let path = Arc::new(Mutex::new(String::new()));
    let p = path.clone();
    let mut ws = match tungstenite::accept_hdr(tls, move |req: &tungstenite::handshake::server::Request, resp| {
        *p.lock().unwrap() = req.uri().to_string();
        Ok(resp)
    }) {
        Ok(ws) => ws,
        Err(e) => {
            log.line(json!({"event": "upgrade_failed", "conn": conn, "error": e.to_string()}));
            return;
        }
    };
    log.line(json!({"event": "upgrade", "conn": conn, "path": *path.lock().unwrap()}));
    let mut seq = 0u64;
    let mut envelope = |kind: &str, body: Value| {
        seq += 1;
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
        json!({"type": kind, "seq": seq, "taken_at": utc(now), "mono_ms": started.elapsed().as_millis() as u64, "body": body}).to_string()
    };
    let mut raw = [0u8; 32];
    SystemRandom::new().fill(&mut raw).expect("random");
    let nonce = URL_SAFE_NO_PAD.encode(raw);
    if ws.send(Message::text(envelope("challenge", json!({"nonce": nonce})))).is_err() {
        log.line(json!({"event": "closed", "conn": conn, "how": "before the challenge"}));
        return;
    }
    // The first message must be the device's hello, with its signature of the nonce.
    let hello = match ws.read() {
        Ok(Message::Text(t)) => t.to_string(),
        other => {
            log.line(json!({"event": "no_hello", "conn": conn, "got": format!("{other:?}")}));
            return;
        }
    };
    log.line(json!({"event": "message", "conn": conn, "raw": hello}));
    let sig = serde_json::from_str::<Value>(&hello).ok().and_then(|v| v["body"]["signature"].as_str().map(str::to_string));
    let ok = sig
        .and_then(|s| URL_SAFE_NO_PAD.decode(s).ok())
        .is_some_and(|s| UnparsedPublicKey::new(&ED25519, device).verify(nonce.as_bytes(), &s).is_ok());
    if !ok {
        log.line(json!({"event": "bad_signature", "conn": conn}));
        let _ = ws.close(None);
        return;
    }
    log.line(json!({"event": "verified", "conn": conn}));
    let _ = ws.send(Message::text(envelope("welcome", json!({}))));
    loop {
        match ws.read() {
            Ok(Message::Text(t)) if t.as_str() == PING => {
                log.line(json!({"event": "ping", "conn": conn}));
                let _ = ws.send(Message::text(PONG));
            }
            Ok(Message::Text(t)) => log.line(json!({"event": "message", "conn": conn, "raw": t.to_string()})),
            Ok(Message::Close(_)) => {
                log.line(json!({"event": "closed", "conn": conn, "how": "close frame"}));
                let _ = ws.flush();
                return;
            }
            Ok(_) => {}
            Err(e) => {
                log.line(json!({"event": "closed", "conn": conn, "how": e.to_string()}));
                return;
            }
        }
    }
}
