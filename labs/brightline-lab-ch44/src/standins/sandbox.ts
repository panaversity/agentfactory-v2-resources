// A stand-in for Cloudflare's Sandbox: a computer the Worker starts for a duty. The lab ships this file.
// Lab 38 uses it so the lab needs no paid plan. The bootcamp's step 14 uses the real one.
//
// What it copies from the real thing (38.9):
// - A sandbox has a name. Starting one with a name you used before gets the same computer.
// - Its working folder lives only while it runs, unless you save() before stop() and restore() after start.
// - internet and env are set when it starts. A job that tries to reach the internet fails when internet is off.
// - Jobs are fixed scripts. This stand-in runs one, "reconcile-month", and returns its recorded output.
import { db } from "../db";
import nov from "../../fixtures/ambient/sandbox/outputs/2026-11.json";
import oct from "../../fixtures/ambient/sandbox/outputs/2026-10.json";

const OUTPUTS: Record<string, unknown> = { "2026-11": nov, "2026-10": oct };
export type Start = { name: string; internet: boolean; env: Record<string, string> };
const starts: Start[] = [];
/** For tests: every start so far, with its settings. */
export const started = () => starts.map((s) => ({ ...s, env: { ...s.env } }));
const running = new Set<string>();

export function start(env: Env, opts: Start) {
  starts.push({ ...opts, env: { ...opts.env } });
  running.add(opts.name);
  const r = db(env);
  const live = () => { if (!running.has(opts.name)) throw new Error(`sandbox ${opts.name} is stopped`); };
  return {
    name: opts.name,
    async writeFile(path: string, content: string) {
      live();
      await r.query(`insert into standin_sandbox_files (name, path, content) values ($1, $2, $3)
        on conflict (name, path) do update set content = excluded.content`, [opts.name, path, content]);
    },
    async readFile(path: string) {
      live();
      const [f] = await r.query(`select content from standin_sandbox_files where name = $1 and path = $2`, [opts.name, path]);
      return f ? (f.content as string) : null;
    },
    async listFiles() {
      live();
      return (await r.query(`select path from standin_sandbox_files where name = $1 order by path`, [opts.name])).map((f: any) => f.path as string);
    },
    /** Run a fixed job. reconcile-month reads in/bank.json and in/ledger.json and writes out/workbook.json. */
    async run(job: string, args: { month: string }) {
      live();
      if (job !== "reconcile-month") return { ok: false, error: `no such job: ${job}` };
      if (opts.internet) return { ok: false, error: "the job tried to download an exchange-rate file; jobs here must not need the internet" };
      for (const p of ["in/bank.json", "in/ledger.json"])
        if (!(await this.readFile(p))) return { ok: false, error: `missing input ${p}` };
      const out = OUTPUTS[args.month];
      if (!out) return { ok: false, error: `no recorded output for ${args.month}` };
      await this.writeFile("out/workbook.json", JSON.stringify(out));
      return { ok: true };
    },
    /** Keep the working folder after stop(). */
    async save() {
      live();
      const files = await r.query(`select path, content from standin_sandbox_files where name = $1`, [opts.name]);
      await r.query(`insert into standin_sandbox_saves (name, files) values ($1, $2)
        on conflict (name) do update set files = excluded.files, saved_at = current_timestamp`, [opts.name, files]);
    },
    /** Bring back the last saved working folder. */
    async restore() {
      live();
      const [s] = await r.query(`select files from standin_sandbox_saves where name = $1`, [opts.name]);
      if (!s) return false;
      const files = typeof s.files === "string" ? JSON.parse(s.files) : s.files;
      for (const f of files) await this.writeFile(f.path, f.content);
      return true;
    },
    /** Stop the computer. Its working folder is gone; only what you saved stays. */
    async stop() {
      await r.query(`delete from standin_sandbox_files where name = $1`, [opts.name]);
      running.delete(opts.name);
    },
  };
}
export type Sandbox = ReturnType<typeof start>;
/** For tests: names of sandboxes still running. An idle sandbox is still billed. */
export const stillRunning = () => [...running];
