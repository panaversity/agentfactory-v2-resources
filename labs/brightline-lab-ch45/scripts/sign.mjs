// Release keys and signatures for the cold-room board's firmware (Lab 45). The kit's equipment: do not change it.
// The release key signs every version every board will ever run, so it never enters this folder, a chat or a log
// (45.3). This script makes a key pair only in a folder OUTSIDE the lab folder, and signs with a key it reads from
// there. A key's `use` is test or production: a production board refuses anything signed with a test key.
//
//   node scripts/sign.mjs new-key --dir DIR --id ID --use test|production    DIR/ID.key.pem (private), DIR/ID.pub (public)
//   node scripts/sign.mjs sign --key DIR/ID.key.pem --id ID --image FILE --out FILE.sig
//   node scripts/sign.mjs trust --dir DIR ID ...                             a board's trust list, YAML, public keys only
//
// A signature file is JSON: { "key_id", "signature" }, the Ed25519 signature of the image file's exact bytes in
// base64url without padding. A public key is base64 SubjectPublicKeyInfo, as Lab 43's resume list holds them.
import { createPrivateKey, generateKeyPairSync, sign as edSign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const lab = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const b64url = (b) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** True when path is the lab folder or inside it. */
export function insideLab(path) {
  mkdirSync(path, { recursive: true });
  const p = realpathSync(path), l = realpathSync(lab);
  return p === l || p.startsWith(l + sep);
}

/** Make a release key pair in dir, outside the lab folder. Returns the two files' paths and the public key. */
export function newKey(dir, id, use) {
  if (!["test", "production"].includes(use)) throw new Error(`use must be test or production, not ${use}`);
  if (insideLab(dir)) throw new Error(`${dir} is inside the lab folder: a release key never goes there`);
  const key = join(dir, `${id}.key.pem`), pub = join(dir, `${id}.pub`);
  if (existsSync(key)) throw new Error(`${key} is there already: a key is made once`);
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  writeFileSync(key, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const spki = publicKey.export({ type: "spki", format: "der" }).toString("base64");
  writeFileSync(pub, JSON.stringify({ id, use, public_key: spki }) + "\n");
  return { key, pub, id, use, public_key: spki };
}

/** Sign an image's exact bytes with the private key in keyFile. */
export function signImage(imageFile, keyFile, id) {
  const signature = edSign(null, readFileSync(imageFile), createPrivateKey(readFileSync(keyFile)));
  return { key_id: id, signature: b64url(signature) };
}

/** A board's trust list: the public keys it accepts, each with its use. */
export function trustList(pubFiles) {
  const keys = pubFiles.map((f) => JSON.parse(readFileSync(f, "utf8")));
  return "# The release keys this board trusts. Public keys only.\nkeys:\n" +
    keys.map((k) => `  - { id: ${k.id}, use: ${k.use}, public_key: "${k.public_key}" }`).join("\n") + "\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = (n) => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
  try {
    if (cmd === "new-key") {
      const k = newKey(opt("--dir"), opt("--id"), opt("--use"));
      console.log(`made ${k.key} (private: keep it there) and ${k.pub}`);
    } else if (cmd === "sign") {
      const s = signImage(opt("--image"), opt("--key"), opt("--id"));
      writeFileSync(opt("--out"), JSON.stringify(s) + "\n");
      console.log(`signed ${opt("--image")} with ${s.key_id}: ${opt("--out")}`);
    } else if (cmd === "trust") {
      const dir = opt("--dir");
      process.stdout.write(trustList(rest.filter((x, i) => x !== "--dir" && rest[i - 1] !== "--dir").map((id) => join(dir, `${id}.pub`))));
    } else {
      console.error("usage: node scripts/sign.mjs new-key|sign|trust ... (see the top of this file)");
      process.exit(2);
    }
  } catch (e) {
    console.error(`sign.mjs: ${e.message}`);
    process.exit(1);
  }
}
