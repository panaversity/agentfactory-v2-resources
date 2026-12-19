//! The device's one link to its twin (Lab 42, Task 1, from 42.1).
//!
//! - The device opens it: one WebSocket over TLS ("wss"), kept for the whole run. Nothing listens on the device.
//! - The twin's certificate is checked against the operating system's trusted list plus the lab's test issuer, and
//!   nothing else (`trust()`). A wrong certificate means no link, and the caller's rules keep running.
//! - The device proves who it is by signing the twin's fresh random value with its own key. The key never travels.
//! - Every message is the caller's: this crate carries text and never adds a device, site or company field.
//!
//! The laptop board drives it on its simulated clock: `open`, `send`, `poll`, `cut` (the router lost power) and `close`.
use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use ring::signature::{Ed25519KeyPair, KeyPair};
use rustls::pki_types::pem::PemObject;
use rustls::pki_types::{CertificateDer, ServerName};
use rustls::{ClientConfig, ClientConnection, RootCertStore, StreamOwned};
use std::io::ErrorKind;
use std::net::TcpStream;
use std::sync::Arc;
use std::time::Duration;
use tungstenite::{Message, WebSocket};

type Socket = WebSocket<StreamOwned<ClientConnection, TcpStream>>;

/// The heartbeat, outside the envelope on purpose: the twin answers this exact text without waking (42.2).
pub const PING: &str = r#"{"type":"ping"}"#;
pub const PONG: &str = r#"{"type":"pong"}"#;

pub struct Link {
    host: String,
    port: u16,
    path: String,
    tls: Arc<ClientConfig>,
    key: Ed25519KeyPair,
    ws: Option<Socket>,
}

/// Where the device's trust comes from: the operating system's list, plus the lab's test issuer if one is given.
/// THIS is the certificate check: `with_root_certificates` makes rustls verify the twin's chain and name against
/// these roots, and refuse the link otherwise. There is no other verifier, and no way to turn it off.
fn trust(extra_ca_pem: Option<&str>) -> Result<Arc<ClientConfig>, String> {
    let mut roots = RootCertStore::empty();
    let native = rustls_native_certs::load_native_certs();
    let (added, _) = roots.add_parsable_certificates(native.certs);
    if let Some(pem) = extra_ca_pem {
        for cert in CertificateDer::pem_slice_iter(pem.as_bytes()) {
            roots.add(cert.map_err(|e| format!("the test issuer's file: {e:?}"))?).map_err(|e| format!("the test issuer: {e}"))?;
        }
    }
    if roots.is_empty() {
        return Err(format!("no trusted issuers: the system's list gave {added} and no test issuer was given"));
    }
    Ok(Arc::new(ClientConfig::builder().with_root_certificates(roots).with_no_client_auth()))
}

/// The device's key id: the SHA-256 of its 32-byte public key, in hex. The twin looks up the enrollment by it,
/// and then makes the device prove it holds the key.
pub fn key_id(public: &[u8]) -> String {
    ring::digest::digest(&ring::digest::SHA256, public).as_ref().iter().map(|b| format!("{b:02x}")).collect()
}

fn private_key(pem: &str) -> Result<Ed25519KeyPair, String> {
    let b64: String = pem.lines().filter(|l| !l.starts_with("-----")).collect();
    let der = STANDARD.decode(b64.trim()).map_err(|e| format!("the device key is not PEM: {e}"))?;
    Ed25519KeyPair::from_pkcs8_maybe_unchecked(&der).map_err(|e| format!("the device key is not an Ed25519 PKCS#8 key: {e}"))
}

impl Link {
    /// `url` is the twin's link, `wss://host[:port]/path`. Plain `ws://` is refused: the link is always TLS.
    pub fn new(url: &str, key_pem: &str, extra_ca_pem: Option<&str>) -> Result<Link, String> {
        let rest = url.strip_prefix("wss://").ok_or_else(|| format!("{url}: the link must be wss://, a WebSocket over TLS"))?;
        let (authority, path) = rest.split_once('/').map(|(a, p)| (a, format!("/{p}"))).unwrap_or((rest, "/".into()));
        let (host, port) = match authority.rsplit_once(':') {
            Some((h, p)) => (h.to_string(), p.parse().map_err(|_| format!("{url}: bad port"))?),
            None => (authority.to_string(), 443),
        };
        Ok(Link { host, port, path, tls: trust(extra_ca_pem)?, key: private_key(key_pem)?, ws: None })
    }

    pub fn is_open(&self) -> bool {
        self.ws.is_some()
    }

    /// Open the link: TCP, TLS with the certificate checked, the WebSocket, then the challenge. `hello` turns the
    /// signature into the device's hello envelope (the caller numbers it). Returns the twin's welcome, or why not.
    pub fn open(&mut self, hello: impl FnOnce(String) -> String) -> Result<String, String> {
        self.ws = None;
        let tcp = TcpStream::connect((self.host.as_str(), self.port)).map_err(|e| format!("could not reach {}:{}: {e}", self.host, self.port))?;
        tcp.set_read_timeout(Some(Duration::from_secs(5))).map_err(|e| e.to_string())?;
        let name = ServerName::try_from(self.host.clone()).map_err(|e| format!("{}: {e}", self.host))?;
        let conn = ClientConnection::new(self.tls.clone(), name).map_err(|e| e.to_string())?;
        let mut tls = StreamOwned::new(conn, tcp);
        // Finish TLS before anything else is sent, so a bad certificate is refused here, by name.
        while tls.conn.is_handshaking() {
            tls.conn.complete_io(&mut tls.sock).map_err(|e| format!("refused the certificate of {}: {e}", self.host))?;
        }
        let url = format!("wss://{}:{}{}{}key={}", self.host, self.port, self.path, if self.path.contains('?') { "&" } else { "?" },
            key_id(self.key.public_key().as_ref()));
        let (mut ws, _) = tungstenite::client::client(url.as_str(), tls).map_err(|e| format!("the twin did not open the link: {e}"))?;
        let challenge = read_text(&mut ws).map_err(|e| format!("no challenge from the twin: {e}"))?;
        let v: serde_json::Value = serde_json::from_str(&challenge).map_err(|e| format!("the challenge is not JSON: {e}"))?;
        let nonce = v["body"]["nonce"].as_str().filter(|_| v["type"] == "challenge").ok_or("the twin's first message is not a challenge")?;
        let signature = URL_SAFE_NO_PAD.encode(self.key.sign(nonce.as_bytes()).as_ref());
        ws.send(Message::text(hello(signature))).map_err(|e| e.to_string())?;
        let welcome = read_text(&mut ws).map_err(|e| format!("the twin did not let the device in: {e}"))?;
        if !welcome.contains(r#""welcome""#) {
            return Err(format!("the twin did not let the device in: {welcome}"));
        }
        // From now on, reads only wait a moment: the board polls on its own clock.
        ws.get_ref().sock.set_read_timeout(Some(Duration::from_millis(1))).map_err(|e| e.to_string())?;
        self.ws = Some(ws);
        Ok(welcome)
    }

    /// Send one message. If the link is gone, it is dropped and the error returned: the caller keeps the message.
    pub fn send(&mut self, text: &str) -> Result<(), String> {
        let ws = self.ws.as_mut().ok_or("no link")?;
        match ws.send(Message::text(text)) {
            Ok(()) => Ok(()),
            Err(e) => {
                self.ws = None;
                Err(format!("the link dropped: {e}"))
            }
        }
    }

    /// Every message waiting from the twin, pongs left out. An error means the link is gone.
    pub fn poll(&mut self) -> Result<Vec<String>, String> {
        let Some(ws) = self.ws.as_mut() else { return Ok(vec![]) };
        let mut out = Vec::new();
        loop {
            match ws.read() {
                Ok(Message::Text(t)) if t.as_str() == PONG => {}
                Ok(Message::Text(t)) => out.push(t.to_string()),
                Ok(Message::Close(_)) => {
                    self.ws = None;
                    return Err("the twin closed the link".into());
                }
                Ok(_) => {}
                Err(tungstenite::Error::Io(e)) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => return Ok(out),
                Err(e) => {
                    self.ws = None;
                    return Err(format!("the link dropped: {e}"));
                }
            }
        }
    }

    /// The router lost power: the link is gone at once, with no goodbye.
    pub fn cut(&mut self) {
        self.ws = None;
    }

    /// The end of a run: say goodbye properly.
    pub fn close(&mut self) {
        if let Some(mut ws) = self.ws.take() {
            let _ = ws.close(None);
            for _ in 0..50 {
                match ws.read() {
                    Err(tungstenite::Error::Io(e)) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => continue,
                    _ => break,
                }
            }
        }
    }
}

fn read_text(ws: &mut Socket) -> Result<String, String> {
    loop {
        match ws.read().map_err(|e| e.to_string())? {
            Message::Text(t) if t.as_str() == PONG => {}
            Message::Text(t) => return Ok(t.to_string()),
            Message::Close(f) => return Err(format!("closed ({})", f.map(|f| f.reason.to_string()).unwrap_or_default())),
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_ws_is_refused() {
        let e = Link::new("ws://localhost:8787/link", "", None).err().unwrap();
        assert!(e.contains("wss"), "{e}");
    }

    #[test]
    fn the_key_id_is_the_sha256_of_the_public_key() {
        assert_eq!(key_id(&[0u8; 32]), "66687aadf862bd776c8fc18b8e9f8e20089714856ee233b3902a591d0d5f2925");
    }
}
