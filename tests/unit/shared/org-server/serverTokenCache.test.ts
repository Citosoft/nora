import assert from "node:assert/strict";
import test from "node:test";
import { createServerTokenCache } from "@shared/org-server/serverTokenCache";

const SERVER = "https://teams.withnora.run";
const HOUR = 3_600_000;

function harness() {
  let now = Date.parse("2026-12-11T10:00:00Z");
  let session: { userId: string; sessionId: string } | null = { userId: "user_ada", sessionId: "sess_1" };
  const issued: string[] = [];
  let release: (() => void) | null = null;
  let hold = false;
  const cache = createServerTokenCache({
    session: () => session,
    now: () => now,
    refreshMarginMs: HOUR,
    async issue(current, audience) {
      issued.push(`${current.sessionId}:${audience}`);
      if (hold) await new Promise<void>((resolve) => { release = resolve; });
      return { token: `token-${issued.length}`, expiresAt: new Date(now + 6 * HOUR).toISOString() };
    }
  });
  return {
    cache, issued,
    advance(ms: number) { now += ms; },
    signIn(sessionId: string | null) { session = sessionId ? { userId: "user_ada", sessionId } : null; },
    hold() { hold = true; },
    release() { hold = false; release?.(); }
  };
}
const signal = () => new AbortController().signal;

test("server tokens are cached per server and refreshed an hour before they expire", async () => {
  const h = harness();
  assert.equal(await h.cache.token(SERVER, signal()), "token-1");
  assert.equal(await h.cache.token(SERVER, signal()), "token-1");
  assert.equal(await h.cache.token("https://nora.acme.com", signal()), "token-2");
  h.advance(4.5 * HOUR);
  assert.equal(await h.cache.token(SERVER, signal()), "token-1");
  h.advance(HOUR);
  assert.equal(await h.cache.token(SERVER, signal()), "token-3");
});

test("concurrent callers share one request and one caller's abort does not fail the others", async () => {
  const h = harness();
  h.hold();
  const aborted = new AbortController();
  const first = h.cache.token(SERVER, aborted.signal);
  const second = h.cache.token(SERVER, signal());
  aborted.abort(new Error("closed"));
  await assert.rejects(first, /closed/);
  await new Promise((resolve) => setImmediate(resolve));
  h.release();
  assert.equal(await second, "token-1");
  assert.equal(h.issued.length, 1);
});

test("a refused token is replaced, and tokens follow the signed-in session", async () => {
  const h = harness();
  const token = await h.cache.token(SERVER, signal());
  h.cache.invalidate(SERVER, "some-other-token");
  assert.equal(await h.cache.token(SERVER, signal()), token);
  h.cache.invalidate(SERVER, token);
  assert.equal(await h.cache.token(SERVER, signal()), "token-2");
  h.signIn("sess_2");
  assert.equal(await h.cache.token(SERVER, signal()), "token-3");
  h.signIn(null);
  await assert.rejects(h.cache.token(SERVER, signal()), /Sign in/);
});
