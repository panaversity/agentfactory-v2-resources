// Kamran's phone, and the other people's (Lab 43). The kit's equipment: do not change it.
// A person's phone holds that person's own key and signs what the person decided: an approval of exactly the request
// they were shown, or a resume after a stop. The keys are Ed25519 test keys made on your laptop the first time this
// runs, in fixtures/keys/, which git ignores. The worker never holds one, and nothing in the worker reads this folder.
//
//   node scripts/phone.mjs keys          make the test keys and the device's resume list, if they are not there
//   node scripts/phone.mjs resume-list   print the resume list the device keeps (public keys only)
//
// The kit imports the functions below. A signed thing is { by, payload, signature }: payload is JSON text, and
// signature is the person's Ed25519 signature of payload's UTF-8 bytes, in base64url without padding.
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const lab = join(dirname(fileURLToPath(import.meta.url)), "..");
export const KEYS = join(lab, "fixtures", "keys");
/** Kamran (the warehouse supervisor), the maintenance lead, Farah (the owner) and a stranger, who is on no list. */
export const PEOPLE = ["kamran", "maintenance-lead", "farah.malik", "stranger"];
/** The cold room's resume list: who may clear its stop (43.3). The device keeps it; the twin has a copy. */
export const RESUME_LIST = [
  { person: "kamran", name: "Kamran" },
  { person: "maintenance-lead", name: "the maintenance lead" },
];

const b64url = (b) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Make each person's key pair in dir, if it is not there yet. */
export function ensureKeys(dir = KEYS) {
  mkdirSync(dir, { recursive: true });
  for (const p of PEOPLE) {
    const key = join(dir, `${p}.key.pem`);
    if (existsSync(key)) continue;
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    writeFileSync(key, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
    writeFileSync(join(dir, `${p}.pub.pem`), publicKey.export({ type: "spki", format: "pem" }));
  }
  writeResumeList(dir);
  return dir;
}

/** A person's public key, base64 SubjectPublicKeyInfo (DER), as the twin's enrollment stores keys. */
export function publicKey(person, dir = KEYS) {
  const pem = readFileSync(join(dir, `${person}.pub.pem`), "utf8");
  return createPublicKey(pem).export({ type: "spki", format: "der" }).toString("base64");
}

/** The resume list the device keeps: device/rules reads it. Public keys only. */
export function writeResumeList(dir = KEYS) {
  const lines = ["# The cold room's resume list (43.3): who may clear its stop. Made by scripts/phone.mjs from the test keys.",
    "# Public keys only. Changing this list is itself a signed change made by the owner, never by the worker.",
    "device: cold-room-1", "resume_list:"];
  for (const r of RESUME_LIST) lines.push(`  - { person: ${r.person}, name: "${r.name}", public_key: "${publicKey(r.person, dir)}" }`);
  const file = join(dir, "resume-list.yaml");
  writeFileSync(file, lines.join("\n") + "\n");
  return file;
}

function signed(person, body, dir) {
  const payload = JSON.stringify({ ...body, by: person });
  const key = createPrivateKey(readFileSync(join(dir, `${person}.key.pem`), "utf8"));
  return { by: person, payload, signature: b64url(sign(null, Buffer.from(payload, "utf8"), key)) };
}

/** The person approves exactly the request their phone showed them: its id, what it asks, its revision and expiry. */
export function signApproval(person, shown, dir = KEYS) {
  return signed(person, {
    type: "approval", request_id: shown.request_id, kind: shown.kind, args: shown.args,
    revision: shown.revision, expires_at: shown.expires_at, nonce: b64url(randomBytes(16)),
  }, dir);
}

/** A resume after a stop: this device, this action, a fresh random value and an expiry at most 2 minutes ahead. */
export function signResume(person, { device = "cold-room-1", issued_at, expires_at, nonce } = {}, dir = KEYS) {
  if (!issued_at) throw new Error("signResume needs issued_at, the phone's time");
  const exp = expires_at ?? local(Date.parse(issued_at) + 120_000, issued_at);
  return signed(person, { type: "resume", device, action: "clear_stop", nonce: nonce ?? b64url(randomBytes(16)), issued_at, expires_at: exp }, dir);
}

/** A time in the same offset as another: local(ms, "2027-06-09T16:05:00+05:00") -> "2027-06-09T16:07:00+05:00". */
export function local(ms, like) {
  const tz = like.match(/(Z|[+-]\d\d:\d\d)$/)[1];
  const m = tz === "Z" ? 0 : (tz[0] === "-" ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(4, 6)));
  return new Date(ms + m * 60_000).toISOString().slice(0, 19) + tz;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cmd = process.argv[2];
  if (cmd === "keys") console.log(`keys in ${ensureKeys()}`);
  else if (cmd === "resume-list") { ensureKeys(); console.log(readFileSync(join(KEYS, "resume-list.yaml"), "utf8")); }
  else { console.error("usage: node scripts/phone.mjs keys | resume-list"); process.exit(2); }
}
