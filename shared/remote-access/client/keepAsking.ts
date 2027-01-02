/** Work on another computer goes on by itself, so a connection that drops for a moment should not look like a failure. */
const TOLERATED_FAILURES = 10;

/** Waits, then asks, and asks again after each failure until the computer has stayed away too long. */
export async function keepAsking<T>(ask: () => Promise<T>, wait: () => Promise<void>): Promise<T> {
  for (let failures = 0; ; failures += 1) {
    await wait();
    try { return await ask(); } catch (cause) { if (failures >= TOLERATED_FAILURES) throw cause; }
  }
}
