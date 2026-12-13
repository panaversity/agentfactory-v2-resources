// The memory tool's handler (Lab 26, Task 2). No model, no network, no key. Each test uses a folder of its own.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { memoryFolder, memoryHandler, readMemoryFile, resolveMemoryPath } from "../src/loop/memory.js";

let root: string;
beforeEach(() => { root = mkdtempSync(path.join(tmpdir(), "memory-")); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });
const dave = { company: "org_brightline", person: "dave" };

describe("the memory handler's two tests (Task 2)", () => {
  it("refuses a path that climbs out of the folder", () => {
    writeFileSync(path.join(root, "secret.txt"), "not yours");
    const memory = memoryHandler(dave, root);
    for (const p of ["/memories/../../secret.txt", "/memories/../secret.txt", "/etc/passwd", "../secret.txt", "/memories/..%2f..%2fsecret.txt", "/memories/a\\..\\..\\secret.txt", "/memoriesX/a.md"]) {
      const r = memory({ command: "view", path: p });
      expect(r.ok, p).toBe(false);
      expect(r.text, p).toContain("outside /memories");
      expect(r.text).not.toContain("not yours");
    }
    expect(memory({ command: "create", path: "/memories/../../made.txt", file_text: "x" }).ok).toBe(false);
    expect(memory({ command: "rename", old_path: "/memories/a.md", new_path: "/memories/../../a.md" }).ok).toBe(false);
  });
  it("never lets one person's run read another person's folder, or another company's", () => {
    memoryHandler(dave, root)({ command: "create", path: "/memories/month-end-progress.md", file_text: "Dave's review" });
    for (const other of [{ company: "org_brightline", person: "ana" }, { company: "org_cedar", person: "dave" }]) {
      const memory = memoryHandler(other, root);
      expect(memory({ command: "view", path: "/memories/month-end-progress.md" }).ok).toBe(false);
      expect(memory({ command: "view", path: "/memories" }).text).toBe("/memories is empty.");
      expect(memory({ command: "view", path: `/memories/../dave/month-end-progress.md` }).ok).toBe(false);
      expect(readMemoryFile(other, "month-end-progress.md", root)).toBeNull();
    }
    expect(() => memoryFolder({ company: "org_brightline", person: "../dave" }, root)).toThrow();
  });
});

describe("the progress file", () => {
  it("is written with the request at the top, then one line a decision", () => {
    const memory = memoryHandler(dave, root);
    const request = "Tell me which open invoices are a problem, and why, with the policy line for each.";
    expect(memory({ command: "create", path: "/memories/month-end-progress.md", file_text: `${request}\n` }).ok).toBe(true);
    expect(memory({ command: "insert", path: "/memories/month-end-progress.md", insert_line: 1, insert_text: "INV-8316: problem (docs/policies/po-matching.md:9). No purchase order. Terms Net 15." }).ok).toBe(true);
    const text = readFileSync(path.join(root, "org_brightline", "dave", "month-end-progress.md"), "utf8");
    expect(text.split("\n")[0]).toBe(request);
    expect(text).toContain("INV-8316: problem (docs/policies/po-matching.md:9)");
    expect(memory({ command: "view", path: "/memories/month-end-progress.md" }).text).toContain("   1\tTell me which open invoices");
    expect(memory({ command: "str_replace", path: "/memories/month-end-progress.md", old_str: "Net 15", new_str: "Net 15, as the vendor's" }).ok).toBe(true);
    expect(readMemoryFile(dave, "month-end-progress.md", root)).toContain("as the vendor's");
  });
  it("resolves only paths under /memories", () => {
    const folder = memoryFolder(dave, root);
    expect(resolveMemoryPath(folder, "/memories/notes/a.md")).toBe(path.join(folder, "notes", "a.md"));
    expect(resolveMemoryPath(folder, "/memories")).toBe(folder);
    expect(resolveMemoryPath(folder, 7)).toBeNull();
  });
});
