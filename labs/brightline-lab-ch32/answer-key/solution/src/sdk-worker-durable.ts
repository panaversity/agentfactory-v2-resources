// Lab 32 answer key, Task 4: the SDK worker made durable with the three additions.
import { RunState, run } from "@openai/agents";
import { SdkWorker } from "./sdk-worker";

export class DurableSdkWorker extends SdkWorker {
  // Addition 2: an idempotency key per invoice, saved before the outside call.
  protected keyFor(invoice: string): string {
    const sql = this.ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS keys (invoice TEXT PRIMARY KEY, key TEXT)`);
    sql.exec(`INSERT OR IGNORE INTO keys VALUES (?, ?)`, invoice, crypto.randomUUID());
    return String(sql.exec(`SELECT key FROM keys WHERE invoice = ?`, invoice).one().key);
  }
  // Addition 1: a checkpoint before the tool runs. The approved state is saved first,
  // marked "in progress", and cleared only when the run has finished.
  async answer(approved: boolean, by: string) {
    const saved = await this.ctx.storage.get<string>("state");
    if (!saved) return { status: "nothing_waiting" };
    const state = await RunState.fromString(this.agent(), saved);
    for (const i of state.getInterruptions()) approved ? state.approve(i) : state.reject(i);
    await this.ctx.storage.put("in_progress", state.toString());
    await this.ctx.storage.setAlarm(Date.now() + 5_000); // Addition 3: a wake-up if we die
    return this.resume(by);
  }
  private async resume(by = "resume") {
    const saved = await this.ctx.storage.get<string>("in_progress");
    if (!saved) return { status: "nothing_in_progress" };
    const state = await RunState.fromString(this.agent(), saved);
    const result = await run(this.agent(), state);
    await this.ctx.storage.put("result", String(result.finalOutput));
    await this.ctx.storage.delete(["state", "in_progress"]);
    await this.ctx.storage.deleteAlarm();
    return { status: "done", text: String(result.finalOutput), by };
  }
  async alarm() { await this.resume(); }
}
