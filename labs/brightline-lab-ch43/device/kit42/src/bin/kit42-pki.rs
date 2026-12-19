//! kit42-pki: makes the lab's test certificates and the device's test key. The lab ships no key: this program
//! makes them on your laptop, the first time the kit runs, and never again unless a file is missing.
//!
//!   cargo run -q -p kit42 --bin kit42-pki -- <lab folder>/fixtures
//!
//! fixtures/certs/
//!   issuer.pem                     the lab's test issuer (a certificate authority made for this lab, nothing else)
//!   twin.pem, twin.key.pem         a server certificate for localhost and 127.0.0.1, from the test issuer: the right one
//!   wrong-name.pem, ...key.pem     a certificate for another name (not-the-twin.test), from the same test issuer
//!   stranger.pem, ...key.pem       a certificate for localhost from an issuer nobody trusts (it signed itself)
//! fixtures/test-keys/
//!   device.key.pem                 the cold room's device key (Ed25519, PKCS#8): a test key, never a real one
//!   device.pub.pem                 its public key (SubjectPublicKeyInfo), which the twin is given when the device is enrolled
//! The issuer's own key is never written down: the kit can't make a fourth certificate from it, and nor can anyone else.
use rcgen::{BasicConstraints, CertificateParams, DnType, IsCa, KeyPair, KeyUsagePurpose, PKCS_ED25519};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

const FILES: [&str; 9] = [
    "certs/issuer.pem", "certs/twin.pem", "certs/twin.key.pem", "certs/wrong-name.pem", "certs/wrong-name.key.pem",
    "certs/stranger.pem", "certs/stranger.key.pem", "test-keys/device.key.pem", "test-keys/device.pub.pem",
];

fn main() -> ExitCode {
    let Some(dir) = std::env::args().nth(1).map(PathBuf::from) else {
        eprintln!("usage: kit42-pki <lab folder>/fixtures");
        return ExitCode::from(2);
    };
    if FILES.iter().all(|f| dir.join(f).exists()) {
        println!("kit42-pki: the test certificates and key are already in {}", dir.display());
        return ExitCode::SUCCESS;
    }
    match make(&dir) {
        Ok(()) => {
            println!("kit42-pki: made the test certificates and the device's test key in {}", dir.display());
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("kit42-pki: {e}");
            ExitCode::FAILURE
        }
    }
}

fn write(dir: &Path, rel: &str, text: &str) -> Result<(), String> {
    let p = dir.join(rel);
    std::fs::create_dir_all(p.parent().unwrap()).map_err(|e| e.to_string())?;
    std::fs::write(&p, text).map_err(|e| format!("{}: {e}", p.display()))
}

fn server(names: &[&str], cn: &str) -> Result<CertificateParams, String> {
    let mut p = CertificateParams::new(names.iter().map(|s| s.to_string()).collect::<Vec<_>>()).map_err(|e| e.to_string())?;
    p.distinguished_name.push(DnType::CommonName, cn);
    Ok(p)
}

fn make(dir: &Path) -> Result<(), String> {
    let e = |x: rcgen::Error| x.to_string();
    // The test issuer.
    let mut ca = CertificateParams::new(Vec::<String>::new()).map_err(e)?;
    ca.distinguished_name.push(DnType::CommonName, "Brightline lab 42 test issuer");
    ca.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    ca.key_usages = vec![KeyUsagePurpose::KeyCertSign, KeyUsagePurpose::CrlSign];
    let ca_key = KeyPair::generate().map_err(e)?;
    let ca_cert = ca.self_signed(&ca_key).map_err(e)?;
    write(dir, "certs/issuer.pem", &ca_cert.pem())?;
    // The right server, and one for another name, both from the test issuer.
    for (file, names, cn) in [("twin", vec!["localhost", "127.0.0.1"], "the twin (lab 42)"), ("wrong-name", vec!["not-the-twin.test"], "not the twin (lab 42)")] {
        let key = KeyPair::generate().map_err(e)?;
        let cert = server(&names, cn)?.signed_by(&key, &ca_cert, &ca_key).map_err(e)?;
        write(dir, &format!("certs/{file}.pem"), &cert.pem())?;
        write(dir, &format!("certs/{file}.key.pem"), &key.serialize_pem())?;
    }
    // A server for the right name, from an issuer nobody trusts.
    let key = KeyPair::generate().map_err(e)?;
    let cert = server(&["localhost", "127.0.0.1"], "a stranger (lab 42)")?.self_signed(&key).map_err(e)?;
    write(dir, "certs/stranger.pem", &cert.pem())?;
    write(dir, "certs/stranger.key.pem", &key.serialize_pem())?;
    // The device's key.
    let device = KeyPair::generate_for(&PKCS_ED25519).map_err(e)?;
    write(dir, "test-keys/device.key.pem", &device.serialize_pem())?;
    write(dir, "test-keys/device.pub.pem", &device.public_key_pem())?;
    Ok(())
}
