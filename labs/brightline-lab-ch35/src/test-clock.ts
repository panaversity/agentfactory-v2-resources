// The test clock. The lab ships this file: `npm run advance -- 3d` uses it.
//
// Pi reads time through the `now` option of Harness.open. Pass clock.now there, and every
// sleep, deadline and token expiry follows this clock. advance() adds time to a saved offset,
// runs the object's alarm, and gives each running operation a moment to wake, so a three-day
// wait expires in seconds. The offset is saved in the object's own storage: it survives a restart.
// In production the offset stays 0 and nothing calls advance().
export class TestClock {
  constructor(private sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS test_clock (id INTEGER PRIMARY KEY CHECK (id = 1), offset_ms INTEGER)`);
  }
  private offset(): number {
    return Number((this.sql.exec(`SELECT offset_ms FROM test_clock WHERE id = 1`).toArray()[0] as any)?.offset_ms ?? 0);
  }
  /** Use as Harness.open(storage, { ..., now: clock.now }). */
  now = () => Date.now() + this.offset();

  /** Move this object's clock forward, then let Pi wake whatever is now due. */
  async advance(ms: number, host: { lifecycle: { alarm(): Promise<unknown> }; harness: any }) {
    this.sql.exec(`INSERT OR REPLACE INTO test_clock VALUES (1, ?)`, this.offset() + ms);
    await host.lifecycle.alarm();
    for (const op of await host.harness.pending()) {
      // A short wait drives Pi to check its timers against the new time. A task that is
      // still waiting stays waiting; the wait is abandoned after one second.
      await host.harness.wait(op.operationId, { signal: AbortSignal.timeout(1000) }).catch(() => {});
    }
    return { offsetMs: this.offset() };
  }
}
