import assert from "node:assert/strict";
import test from "node:test";
import { createOAuthCallbackHost } from "@main/connectors/oauthCallback";
import { ConnectorSignInStopped } from "@main/connectors/signInStopped";

const refused = (url: string) => assert.rejects(fetch(url), (error: Error) => (error.cause as NodeJS.ErrnoException | undefined)?.code === "ECONNREFUSED");

test("the callback resolves the code for its own state and ignores others", async (t) => {
  const host = createOAuthCallbackHost({ preferredPort: 0 });
  t.after(() => host.close());
  const callback = await host.open();
  assert.match(callback.redirectUrl, /^http:\/\/127\.0\.0\.1:\d+\/callback$/);
  const code = callback.waitForCode("expected", new AbortController().signal);
  const stranger = await fetch(`${callback.redirectUrl}?code=x&state=other`);
  assert.equal(stranger.status, 400);
  const page = await fetch(`${callback.redirectUrl}?code=granted&state=expected`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /return to Nora/);
  assert.equal(await code, "granted");
});

test("a provider error or a cancelled sign-in rejects the wait", async (t) => {
  const host = createOAuthCallbackHost({ preferredPort: 0 });
  t.after(() => host.close());
  const callback = await host.open();
  const denied = assert.rejects(callback.waitForCode("s", new AbortController().signal), /User <denied>/);
  await fetch(`${callback.redirectUrl}?error=access_denied&error_description=${encodeURIComponent("User <denied>")}&state=s`)
    .then(async (response) => assert.doesNotMatch(await response.text(), /<denied>/, "provider text is escaped"));
  await denied;
  const controller = new AbortController();
  const cancelled = callback.waitForCode("t", controller.signal);
  controller.abort(new ConnectorSignInStopped("timed-out"));
  await assert.rejects(cancelled, /timed out/);
});

test("a taken preferred port falls back to a free one", async (t) => {
  const first = createOAuthCallbackHost({ preferredPort: 0 });
  t.after(() => first.close());
  const port = Number(new URL((await first.open()).redirectUrl).port);
  const second = createOAuthCallbackHost({ preferredPort: port });
  t.after(() => second.close());
  assert.notEqual(new URL((await second.open()).redirectUrl).port, String(port));
});

test("the listener closes as soon as a successful sign-in releases it", async () => {
  const host = createOAuthCallbackHost({ preferredPort: 0 });
  const callback = await host.open();
  const code = callback.waitForCode("s", new AbortController().signal);
  await fetch(`${callback.redirectUrl}?code=c&state=s`);
  assert.equal(await code, "c");
  await callback.close();
  await refused(callback.redirectUrl);
});

test("a retry reuses the same port while the previous attempt is still shutting down, and each code reaches only its own attempt", async (t) => {
  const host = createOAuthCallbackHost({ preferredPort: 0 });
  t.after(() => host.close());
  const first = await host.open();
  const firstWait = new AbortController();
  const firstCode = first.waitForCode("first", firstWait.signal);
  // A new sign-in opens its callback before the replaced one has released its own.
  const second = await host.open();
  firstWait.abort(new ConnectorSignInStopped("replaced"));
  await assert.rejects(firstCode, /newer sign-in/);
  await first.close();
  assert.equal(second.redirectUrl, first.redirectUrl);

  const secondCode = second.waitForCode("second", new AbortController().signal);
  const late = await fetch(`${first.redirectUrl}?code=old&state=first`);
  assert.equal(late.status, 410);
  assert.match(await late.text(), /This sign-in was replaced/);
  await fetch(`${second.redirectUrl}?code=new&state=second`);
  assert.equal(await secondCode, "new");
});

test("after a sign-in times out, a browser returning late gets a page instead of a refused connection, until the grace period ends", async () => {
  const host = createOAuthCallbackHost({ preferredPort: 0, lingerMs: 300 });
  const callback = await host.open();
  const waiting = new AbortController();
  const code = callback.waitForCode("slow", waiting.signal);
  waiting.abort(new ConnectorSignInStopped("timed-out"));
  await assert.rejects(code, /timed out/);
  await callback.close();

  const late = await fetch(`${callback.redirectUrl}?code=late&state=slow`);
  assert.equal(late.status, 410);
  assert.match(await late.text(), /Sign-in timed out[\s\S]*start the sign-in again/);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await refused(callback.redirectUrl);
});

test("a new sign-in during the grace period keeps the listener, and closing the host stops it at once", async () => {
  const host = createOAuthCallbackHost({ preferredPort: 0, lingerMs: 60_000 });
  const first = await host.open();
  const waiting = new AbortController();
  void first.waitForCode("gone", waiting.signal).catch(() => undefined);
  waiting.abort(new ConnectorSignInStopped("cancelled"));
  await first.close();
  const second = await host.open();
  assert.equal(second.redirectUrl, first.redirectUrl);
  assert.match(await (await fetch(`${second.redirectUrl}?code=x&state=gone`)).text(), /Sign-in was cancelled/);
  await second.close();
  await host.close();
  await refused(second.redirectUrl);
});
