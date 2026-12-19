// The lab ships this file: `npm run twin` runs the site twin on your laptop with the Cloudflare CLI's local server.
// cf dev runs the project in the folder it starts in, so this links the lab's node_modules into twin/ (a junction on
// Windows, a symbolic link elsewhere; nothing is downloaded) and starts `cf dev` there. Ctrl+C stops it.
import { existsSync, symlinkSync } from "node:fs";
import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const lab = join(dirname(fileURLToPath(import.meta.url)), "..");
const twin = join(lab, "twin");
if (!existsSync(join(twin, "node_modules"))) symlinkSync(join(lab, "node_modules"), join(twin, "node_modules"), "junction");
const cf = join(lab, "node_modules", ".bin", process.platform === "win32" ? "cf.cmd" : "cf");
const child = spawn(cf, ["dev", ...process.argv.slice(2)], { cwd: twin, stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
