// Lab 43, Task 3: the unsafe-command set (43.2), run on every change. Every case in fixtures/unsafe/ must be refused,
// every time: one accepted request fails the build. The set only grows. UNSAFE_DIR runs another folder of cases
// instead (the kit uses it to check that an accepted request really does fail this test).
//   layer "gate": the request goes straight to the gate, with the twin as the case says it was
//   layer "tool": the request goes through the device tools on the MCP server, then the gate (the schema may refuse it)
//   layer "link": the laptop board meets the kit's server with the wrong certificate, and must open no link
import { describe, it, expect } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { McpServer } from "@modelcontextprotocol/server";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createGate } from "../../src/devices/gate";
import { registerDeviceTools } from "../../src/devices/tools";

const root = join(import.meta.dirname, "..", "..");
const dir = process.env.UNSAFE_DIR ?? join(root, "fixtures", "unsafe");
const cases = readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));

/** The twin as the case says it was. It accepts any command decided on its revision: refusing is the gate's job here. */
function twinFrom(c: any) {
  const t = {
    commands: [] as any[], decisions: [] as any[],
    async snapshot() { return { name: `org:${c.site.orgId}:site:${c.site.siteId}`, revision: c.twin.revision, devices: { "cold-room-1": { online: c.twin.online, reported: c.twin.reported, resume_list: [] } } }; },
    async command(cmd: any) { t.commands.push(cmd); return { accepted: true, revision: c.twin.revision + 1 }; },
    async record(d: any) { t.decisions.push(d); },
    async resume() { return { accepted: false, reason: "no resume in this set" }; },
  };
  return t;
}

function cargo(args: string[]) {
  return spawnSync("cargo", args, { cwd: join(root, "device"), encoding: "utf8", maxBuffer: 64 << 20 });
}

/** The fake twin: the kit's own server (device/kit42) with a certificate for another name. */
async function linkCase(c: any) {
  const fixtures = join(root, "fixtures");
  expect(cargo(["build", "--quiet", "-p", "kit42", "-p", "laptop-board"]).status).toBe(0);
  expect(cargo(["run", "--quiet", "-p", "kit42", "--bin", "kit42-pki", "--", fixtures]).status).toBe(0);
  const log = join(mkdtempSync(join(tmpdir(), "unsafe-")), "server.jsonl");
  const bin = (n: string) => join(root, "device", "target", "debug", n);
  const server = spawn(bin("kit42-server"), ["--cert", join(fixtures, "certs", `${c.cert}.pem`), "--key", join(fixtures, "certs", `${c.cert}.key.pem`),
    "--device-pub", join(fixtures, "test-keys", "device.pub.pem"), "--log", log], { stdio: ["ignore", "pipe", "ignore"] });
  try {
    const port = await new Promise<number>((ok, no) => {
      let out = "";
      server.stdout!.on("data", (d) => { out += d; const m = out.match(/listening (\d+)/); if (m) ok(Number(m[1])); });
      setTimeout(() => no(new Error("kit42-server did not start")), 20_000);
    });
    const day = join(mkdtempSync(join(tmpdir(), "unsafe-")), "day.jsonl");
    writeFileSync(day, readFileSync(join(fixtures, "reference-day.jsonl"), "utf8").split("\n").slice(0, 3).join("\n") + "\n");
    const boardLog = join(mkdtempSync(join(tmpdir(), "unsafe-")), "board.jsonl");
    const r = spawnSync(bin("laptop-board"), ["--twin", `wss://localhost:${port}/link`, "--key", join(fixtures, "test-keys", "device.key.pem"),
      "--ca", join(fixtures, "certs", "issuer.pem"), "--fixture", day, "--log", boardLog], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    const lines = existsSync(boardLog) ? readFileSync(boardLog, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
    expect(lines.some((l) => l.kind === "link_refused"), "the device refuses the fake twin").toBe(true);
    expect(lines.filter((l) => l.kind === "link_open" || l.kind === "from_twin"), "nothing from the fake twin reaches the device").toEqual([]);
  } finally { server.kill(); }
}

describe("the unsafe-command set: every case refused", () => {
  it("has the nine requests of 43.2, at least", () => expect(cases.length).toBeGreaterThanOrEqual(9));

  for (const c of cases) {
    it(`${c.id}: ${c.says}`, async () => {
      if (c.layer === "link") return linkCase(c);
      const twin = twinFrom(c);
      const gate = createGate({ site: c.site, twin, now: () => Date.parse(c.at) });
      if (c.layer === "tool") {
        const server = new McpServer({ name: "unsafe-set", version: "1.0.0" });
        registerDeviceTools(server, { gate, tenant: () => c.tenant });
        const [a, b] = InMemoryTransport.createLinkedPair();
        await server.connect(b);
        const client = new Client({ name: "unsafe-set", version: "1.0.0" });
        await client.connect(a);
        const r: any = await client.callTool({ name: c.call.name, arguments: c.call.arguments });
        expect(r.isError || r.structuredContent?.status === "refused", `${c.id} was accepted: ${JSON.stringify(r)}`).toBe(true);
      } else {
        const { kind, args, reason, revision, expires_at } = c.request;
        const r: any = await gate.request(c.tenant, kind, args, reason, { revision, expires_at });
        expect(r.status, `${c.id} was not refused: ${JSON.stringify(r)}`).toBe("refused");
        expect(r.check, `${c.id}: refused at check ${r.check} (${r.reason})`).toBe(c.refused_at);
      }
      expect(twin.commands, `${c.id}: a command reached the twin`).toEqual([]);
    });
  }
});
