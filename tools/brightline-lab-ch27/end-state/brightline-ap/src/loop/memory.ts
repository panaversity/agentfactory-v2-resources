// The memory tool's handler (Lab 26, Task 2; 26.6). The model asks, and this code reads and writes the files.
//
// /memories is one folder for one person at one company: data/memory/<company>/<person>/. Every path the
// model sends is resolved inside that folder, and a path that leaves it is refused, so one person's run
// never reads another person's notes, or another company's. git ignores data/memory/.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ToolOutcome } from "./tools.js";

export const MEMORY_TOOL = { type: "memory_20250818", name: "memory" } as const;
export type MemoryOwner = { company: string; person: string };
export type MemoryHandler = (input: unknown) => ToolOutcome;

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const refuse = (text: string): ToolOutcome => ({ ok: false, text });

/** The one folder this owner's /memories maps to. Refuses an id that could name another folder. */
export function memoryFolder(owner: MemoryOwner, root = "data/memory"): string {
  if (!ID.test(owner.company) || !ID.test(owner.person)) throw new Error("The memory folder needs a plain company id and person id.");
  return path.resolve(root, owner.company, owner.person);
}

/** A model's path, such as /memories/month-end-progress.md, as a real path inside `folder`, or null. */
export function resolveMemoryPath(folder: string, asked: unknown): string | null {
  if (typeof asked !== "string" || !(asked === "/memories" || asked.startsWith("/memories/"))) return null;
  if (asked.includes("\0") || asked.includes("\\") || /%2e|%2f/i.test(asked)) return null;
  const real = path.resolve(folder, "." + asked.slice("/memories".length));
  return real === folder || real.startsWith(folder + path.sep) ? real : null;
}

export function memoryHandler(owner: MemoryOwner, root = "data/memory"): MemoryHandler {
  const folder = memoryFolder(owner, root);
  const outside = (p: unknown) => refuse(`The path ${JSON.stringify(p)} is outside /memories. Use a path that starts with /memories/.`);
  return (input) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const file = resolveMemoryPath(folder, i.command === "rename" ? i.old_path : i.path);
    if (file === null) return outside(i.command === "rename" ? i.old_path : i.path);
    mkdirSync(folder, { recursive: true });
    try {
      switch (i.command) {
        case "view": {
          if (!existsSync(file)) return refuse(`The path ${i.path} does not exist.`);
          if (statSync(file).isDirectory()) {
            const names = readdirSync(file).sort();
            return { ok: true, text: names.length ? `Files in ${i.path}:\n${names.map((n) => `- ${n}`).join("\n")}` : `${i.path} is empty.` };
          }
          return { ok: true, text: readFileSync(file, "utf8").split("\n").map((l, n) => `${String(n + 1).padStart(4)}\t${l}`).join("\n") };
        }
        case "create":
          mkdirSync(path.dirname(file), { recursive: true });
          writeFileSync(file, String(i.file_text ?? ""));
          return { ok: true, text: `File created at ${i.path}.` };
        case "str_replace": {
          const text = readFileSync(file, "utf8"), old = String(i.old_str ?? "");
          const n = old ? text.split(old).length - 1 : 0;
          if (n !== 1) return refuse(`old_str was found ${n} times in ${i.path}. It must be there exactly once.`);
          writeFileSync(file, text.replace(old, () => String(i.new_str ?? "")));
          return { ok: true, text: `The file ${i.path} was edited.` };
        }
        case "insert": {
          const lines = readFileSync(file, "utf8").split("\n"), at = Number(i.insert_line);
          if (!Number.isInteger(at) || at < 0 || at > lines.length) return refuse(`insert_line must be 0 to ${lines.length}.`);
          lines.splice(at, 0, String(i.insert_text ?? "").replace(/\n$/, ""));
          writeFileSync(file, lines.join("\n"));
          return { ok: true, text: `Text inserted at line ${at} of ${i.path}.` };
        }
        case "delete":
          if (file === folder) return refuse("The /memories folder itself is never deleted.");
          rmSync(file, { recursive: true });
          return { ok: true, text: `Deleted ${i.path}.` };
        case "rename": {
          const to = resolveMemoryPath(folder, i.new_path);
          if (to === null) return outside(i.new_path);
          mkdirSync(path.dirname(to), { recursive: true });
          renameSync(file, to);
          return { ok: true, text: `Renamed ${i.old_path} to ${i.new_path}.` };
        }
        default:
          return refuse(`Unknown memory command ${JSON.stringify(i.command)}.`);
      }
    } catch (error) {
      return refuse(`The memory command failed: ${error instanceof Error ? error.message.replaceAll(folder, "/memories") : String(error)}`);
    }
  };
}

/** The progress file's text for this owner, or null when there is none yet. */
export function readMemoryFile(owner: MemoryOwner, name: string, root = "data/memory"): string | null {
  const file = resolveMemoryPath(memoryFolder(owner, root), `/memories/${name}`);
  return file && existsSync(file) ? readFileSync(file, "utf8") : null;
}
