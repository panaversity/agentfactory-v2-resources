// Get the Python Worker (servers/ap-py) ready for `pywrangler dev` or `pywrangler deploy`.
// A Python Worker bundles only its src/ folder and the packages its pyproject.toml lists. So the connector's
// code is copied from py/brightline_ap into src/, and the data and policy files into assets/ (the same files
// the TypeScript Worker ships). Both copies are git-ignored: py/ stays the one place the code lives, and
// py/'s own pins (for your computer and the tests) never reach the Worker, which takes the versions
// Pyodide offers.
import { execFileSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";

rmSync("servers/ap-py/src/brightline_ap", { recursive: true, force: true });
cpSync("py/brightline_ap", "servers/ap-py/src/brightline_ap", { recursive: true, filter: (path) => !path.includes("__pycache__") });
console.log("copied py/brightline_ap to servers/ap-py/src/");
execFileSync("node", ["../ap-ts/scripts/copy-assets.ts"], { cwd: "servers/ap-py", stdio: "inherit" });
