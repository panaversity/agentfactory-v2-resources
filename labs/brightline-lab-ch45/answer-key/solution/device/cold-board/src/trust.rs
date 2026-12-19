//! Task 4: what the board trusts. Its trust list is written at the factory (`flash --trust`), as secure boot burns a
//! key's digest into the chip: an update can't change it. A signature names its key; the board checks the image's
//! exact bytes against that key, and a production board never accepts a test key, even one on its list by mistake.
use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use ring::signature::{ED25519, UnparsedPublicKey};
use serde::Deserialize;

#[derive(Deserialize)]
struct TrustFile {
    keys: Vec<Key>,
}

#[derive(Deserialize, Clone)]
pub struct Key {
    pub id: String,
    #[serde(rename = "use")]
    pub usage: String,
    pub public_key: String,
}

#[derive(Deserialize)]
struct Signature {
    key_id: String,
    signature: String,
}

pub fn keys(trust: &str) -> Result<Vec<Key>, String> {
    let f: TrustFile = serde_yaml_ng::from_str(trust).map_err(|e| format!("the board's trust list does not read: {e}"))?;
    Ok(f.keys)
}

/// Is `image` signed by a key this board trusts? Returns the key's id, or why not. `role` is board.json's: a board with
/// no role, or one that is neither test nor production, installs nothing, as one with no trust list trusts no key.
pub fn check(image: &[u8], sig: Option<&str>, trust: &[Key], role: Option<&str>) -> Result<String, String> {
    let production = match role {
        Some("production") => true,
        Some("test") => false,
        Some(other) => return Err(format!("the board's role is {other:?}, neither test nor production: nothing is installed")),
        None => return Err("the board has no role in board.json: nothing is installed".into()),
    };
    let Some(sig) = sig else {
        return Err("unsigned: the image came with no signature".into());
    };
    let s: Signature = serde_json::from_str(sig).map_err(|_| "unsigned: the signature file is not a signature".to_string())?;
    let Some(key) = trust.iter().find(|k| k.id == s.key_id) else {
        return Err(format!("signed with {}, a key this board doesn't trust ({})", s.key_id, trust.iter().map(|k| k.id.as_str()).collect::<Vec<_>>().join(", ")));
    };
    if production && key.usage != "production" {
        return Err(format!("signed with {}, a {} key: a production board runs only firmware signed with a production key", key.id, key.usage));
    }
    let spki = STANDARD.decode(key.public_key.trim()).map_err(|_| format!("the trust list's key {} is not base64", key.id))?;
    if spki.len() != 44 {
        return Err(format!("the trust list's key {} is not an Ed25519 public key", key.id));
    }
    let signature = URL_SAFE_NO_PAD.decode(s.signature.trim()).map_err(|_| "the signature is not base64url".to_string())?;
    UnparsedPublicKey::new(&ED25519, &spki[12..])
        .verify(image, &signature)
        .map_err(|_| format!("the signature does not match the image: changed after it was signed, or not signed with {}", key.id))?;
    Ok(key.id.clone())
}

#[cfg(test)]
mod tests {
    use super::check;

    #[test]
    fn a_board_with_no_role_or_an_unknown_one_installs_nothing() {
        let sig = Some(r#"{"key_id": "test-1", "signature": "AA"}"#);
        assert!(check(b"image", sig, &[], None).is_err_and(|e| e.contains("no role")));
        assert!(check(b"image", sig, &[], Some("Production")).is_err_and(|e| e.contains("neither test nor production")));
        // A known role goes on to the signature, which this empty trust list refuses.
        assert!(check(b"image", sig, &[], Some("test")).is_err_and(|e| e.contains("doesn't trust")));
    }
}
