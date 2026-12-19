// The lab ships this test. It runs in Node on your laptop (the "device" project in vitest.config.ts), not in the Worker:
// it drives cargo in device/. Each part fails until its task is built; Task 6 is skipped until NOTES.md records your decision.
// Tasks 1, 2, 3 and 6 run the Rust tests in device/kit41/tests/. Tasks 4 and 5 run the laptop board and read its log.
import { it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, mkdtempSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const root = join(import.meta.dirname, "..");
const device = join(root, "device");
const has = (rel: string) => existsSync(join(device, rel));

function cargo(args: string[]) {
  const r = spawnSync("cargo", args, { cwd: device, encoding: "utf8", env: { ...process.env, CARGO_TERM_COLOR: "never" }, maxBuffer: 64 << 20 });
  if (r.error) throw new Error(`cargo did not run (${r.error.message}). Is Rust installed? Task 0 checks it.`);
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}
const tail = (s: string, n = 25) => s.trim().split("\n").slice(-n).join("\n");

function needRules() {
  expect(has("rules/Cargo.toml"), "device/rules not found: Task 1 makes the crate").toBe(true);
  expect(has("cold-room.yaml"), "device/cold-room.yaml not found: Task 1 writes it").toBe(true);
}
function rustKit(name: string) {
  needRules();
  const r = cargo(["test", "--quiet", "-p", "kit41", "--test", name]);
  expect(r.status, `cargo test -p kit41 --test ${name} failed:\n${tail(r.out)}`).toBe(0);
}

type Line = { at: string; kind: string; [k: string]: any };
function board(args: string[]) {
  expect(has("laptop-board/Cargo.toml"), "laptop-board not found: Task 4 makes device/laptop-board").toBe(true);
  const r = cargo(["run", "--quiet", "-p", "laptop-board", "--", ...args]);
  return r;
}
function day(extra: string[] = []): Line[] {
  const log = join(mkdtempSync(join(tmpdir(), "kit41-")), "day.log.jsonl");
  const r = board(["--no-network", "--log", log, ...extra]);
  expect(r.status, `the laptop board failed on the reference day:\n${tail(r.out)}`).toBe(0);
  return readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
}

// Every .rs file under a folder, with // comments removed.
function rust(dir: string): { file: string; code: string }[] {
  const out: { file: string; code: string }[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".rs")) out.push({ file: p.slice(root.length + 1), code: readFileSync(p, "utf8").replace(/\/\/.*$/gm, "") });
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}
const crossing = (files: { file: string; code: string }[], re: RegExp) =>
  files.filter((f) => re.test(f.code)).map((f) => `${f.file}: ${f.code.match(re)![0]}`);
const NETWORK = /std::net|TcpStream|TcpListener|UdpSocket|\breqwest\b|\bureq\b|\bhyper\b|\btokio\b|\bsocket2\b/;

it("Task 1: the cold room's limits, and a file that disagrees refuses to start", () => rustKit("task1"));

it("Task 2: the rules, with hysteresis", () => rustKit("task2"));

it("Task 3: the latched stop survives a restart", () => rustKit("task3"));

it("Task 4: the laptop board feeds events in and decides nothing", () => {
  needRules();
  expect(has("laptop-board/Cargo.toml"), "laptop-board not found: Task 4 makes device/laptop-board").toBe(true);
  // The architecture check.
  const rules = rust(join(device, "rules", "src")).map((f) => ({ ...f, code: f.code.replace(/#\[cfg\(test\)\][\s\S]*$/, "") }));
  expect(rules.length, "device/rules/src has Rust files").toBeGreaterThan(0);
  expect(crossing(rules, /std::fs|std::net|std::time|SystemTime|Instant::|std::env|std::process|File::|print!|println!|eprintln!|std::io::std/),
    "nothing in device/rules reads a file, a clock or the network, or prints").toEqual([]);
  const boardSrc = rust(join(device, "laptop-board", "src"));
  expect(crossing(boardSrc, /\b\d+\.\d+\b/), "no temperature (or any decimal) in device/laptop-board: a rule has leaked out of the library").toEqual([]);
  expect(crossing(boardSrc, /\blimits\s*\.\s*[a-z_]+/), "the board passes the limits to the rules and reads none of them").toEqual([]);
  // --no-network means exactly that: no network code, no network crate, and the board will not run without the flag.
  expect(crossing([...rules, ...boardSrc], NETWORK), "no network code in device/rules or device/laptop-board").toEqual([]);
  for (const crate of ["rules", "laptop-board"]) {
    const toml = readFileSync(join(device, crate, "Cargo.toml"), "utf8");
    expect(toml.match(NETWORK)?.[0], `no network crate in device/${crate}/Cargo.toml`).toBeUndefined();
  }
  const refused = board([]);
  expect(refused.status, "without --no-network the board refuses to run: it has no link until Lab 42").not.toBe(0);
  // It runs the day, and a restart with the stop latched comes back stopped.
  const latch = join(mkdtempSync(join(tmpdir(), "kit41-")), "stop-latch");
  const first = day(["--latch", latch]);
  expect(first.filter((l) => l.kind === "reading").length, "every reading of the day is logged").toBe(481);
  expect(first.every((l) => /^\d\d:\d\d:\d\d$/.test(l.at)), "every log line has its time, HH:MM:SS").toBe(true);
  expect(first[0], "the first line says how the device started").toMatchObject({ kind: "start", latched: false });
  const again = day(["--latch", latch]);
  expect(again[0], "restarted with the same latch file, the device comes back stopped").toMatchObject({ kind: "start", latched: true });
  // A socket guard where the system has one: on Linux with strace, the board opens no network socket.
  const strace = spawnSync("strace", ["-V"], { encoding: "utf8" });
  const bin = join(device, "target", "debug", process.platform === "win32" ? "laptop-board.exe" : "laptop-board");
  if (!strace.error && strace.status === 0 && existsSync(bin)) {
    const trace = join(mkdtempSync(join(tmpdir(), "kit41-")), "trace");
    spawnSync("strace", ["-f", "-e", "trace=socket,connect", "-o", trace, bin, "--no-network", "--log", trace + ".log"], { encoding: "utf8" });
    if (existsSync(trace)) expect(readFileSync(trace, "utf8").match(/socket\(AF_INET6?\b.*/)?.[0], "a network socket was opened").toBeUndefined();
  }
});

it("Task 5: the reference day with the link cut", () => {
  needRules();
  const log = day();
  const at = (kind: string, f: (l: Line) => boolean = () => true) => log.filter((l) => l.kind === kind && f(l));
  const readings = at("reading");
  const celsius = (t: string) => readings.find((r) => r.at === t)?.celsius;
  // The compressor: to full at the first reading above 5.0 °C, released at the first below 4.0 °C, and never off.
  const firstAbove = readings.find((r) => r.celsius > 5.0)!;
  const firstBelow = readings.find((r) => r.at > firstAbove.at && r.celsius < 4.0)!;
  const compressor = at("action", (l) => l.actuator === "compressor");
  expect(compressor.map((l) => [l.at, l.value]), "every compressor change").toEqual([[firstAbove.at, "full"], [firstBelow.at, "on"]]);
  expect([firstAbove.at, firstBelow.at]).toEqual(["11:20:00", "12:05:00"]);
  // The refusals: 11:30, quoting 5.0 °C, and 15:20, because the stop is latched. Nothing else.
  const refused = at("refused");
  expect(refused.map((l) => [l.at, l.command]), "every refused command").toEqual([["11:30:00", "cmd-1130-farah"], ["15:20:00", "cmd-1520-restart-fan"]]);
  expect(refused[0].reason, "the 11:30 refusal quotes the limit").toContain("5.0");
  expect(celsius("11:30:00"), "the room at 11:30").toBeGreaterThan(5.0);
  expect(refused[1].reason).toContain("stop latched");
  // The buzzer: at 2 minutes, then every 2 minutes, while the door is open, for at most 10 seconds each time.
  const sec = (t: string) => t.split(":").reduce((a, x) => a * 60 + Number(x), 0);
  const buzzOn = at("action", (l) => l.actuator === "buzzer" && l.value === "on").map((l) => l.at);
  const buzzOff = at("action", (l) => l.actuator === "buzzer" && l.value === "off").map((l) => l.at);
  expect(buzzOn, "the buzzer while the door is open, 11:05 to 11:13").toEqual(["11:07:00", "11:09:00", "11:11:00"]);
  expect(buzzOff.map((t, i) => sec(t) - sec(buzzOn[i])).every((d) => d > 0 && d <= 10), `each sound lasts at most 10 seconds: off at ${buzzOff}`).toBe(true);
  // 15:00: the stop. The fan stops, the compressor keeps cooling, and the latch is saved.
  expect(at("action", (l) => l.at === "15:00:00").map((l) => [l.actuator, l.value]), "the stop state at 15:00").toEqual([["fan", "off"]]);
  expect(at("action", (l) => l.at >= "15:00:00" && l.actuator === "compressor"), "the compressor keeps cooling through the stop").toEqual([]);
  expect(at("fault"), "no fault on the reference day").toEqual([]);
});

const notes = existsSync(join(root, "NOTES.md")) ? readFileSync(join(root, "NOTES.md"), "utf8") : "";
const task6 = notes.split(/^#+\s*/m).find((s) => /^Task 6\b/.test(s));
it.skipIf(!task6)("Task 6: two rules that disagree (extension)", () => {
  rustKit("task6");
  expect(/Sana Iqbal|refus/i.test(task6!), "NOTES.md, Task 6: who must agree to change the range (it is a food-safety rule), or that the request is refused").toBe(true);
});
