import assert from "node:assert/strict";
import test from "node:test";
import { createConnectorService, SIGN_IN_TIMEOUT_MS } from "@main/connectors/service";
import type { ConnectorServiceOptions } from "@main/types/connectors/connectors.types";
import { startFakeMcpServer } from "./fakeMcpServer";
import { storeFixture, until } from "./fixture";

let ids = 0;
const nextId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`;

async function oauthConnector(t: test.TestContext, options: Partial<ConnectorServiceOptions> & Pick<ConnectorServiceOptions, "openExternal">) {
  const upstream = await startFakeMcpServer({ auth: "oauth" });
  t.after(() => upstream.close());
  const { store } = storeFixture(t);
  const service = createConnectorService({ store, onChanged: () => {}, nextId, callbackPort: 0, ...options });
  t.after(() => service.close());
  const [created] = await service.create({ name: "Calendar", url: upstream.url, auth: { kind: "oauth" } });
  assert.ok(created);
  await until(() => service.list().find((connector) => connector.id === created.id)?.status === "needs-auth", "needs-auth");
  const connector = () => service.list().find((entry) => entry.id === created.id);
  return { service, id: created.id, connector };
}

/** The callback the browser would be sent to for this authorization request. */
const callbackFor = (authorization: URL, code: string): string => {
  const target = new URL(authorization.searchParams.get("redirect_uri") ?? "");
  target.searchParams.set("code", code);
  target.searchParams.set("state", authorization.searchParams.get("state") ?? "");
  return target.href;
};

test("a sign-in that runs out of time says so in Nora, and the late browser gets a timed-out page", async (t) => {
  const opened: URL[] = [];
  // The wait only runs out once the browser is open, however slow the machine is.
  const { service, id, connector } = await oauthConnector(t, { openExternal: async (url) => {
    opened.push(new URL(url));
    setImmediate(() => t.mock.timers.tick(SIGN_IN_TIMEOUT_MS));
  } });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await assert.rejects(service.signIn(id), /^Error: Sign-in to Calendar timed out\. Try again\.$/);
  assert.equal(connector()?.status, "needs-auth");
  assert.equal(connector()?.message, "Sign-in to Calendar timed out. Try again.");

  const [authorization] = opened;
  assert.ok(authorization);
  const late = await fetch(callbackFor(authorization, "too-late"));
  assert.equal(late.status, 410);
  assert.match(await late.text(), /Sign-in timed out/);
});

test("starting sign-in again replaces the waiting one on the same callback, and only the new one completes", async (t) => {
  const opened: URL[] = [];
  let visit = false;
  const { service, id, connector } = await oauthConnector(t, {
    openExternal: async (url) => {
      opened.push(new URL(url));
      // The second attempt's browser finishes at once; the first one's tab is left on the consent screen.
      if (visit) await fetch(url);
    }
  });
  const first = service.signIn(id);
  const firstOutcome = assert.rejects(first, /A newer sign-in replaced this one/);
  await until(() => opened.length === 1, "first browser");
  visit = true;
  await service.signIn(id);
  await firstOutcome;
  assert.equal(connector()?.status, "connected", "the replaced attempt does not overwrite the newer one's result");

  const [stale, fresh] = opened;
  assert.ok(stale && fresh);
  assert.equal(stale.searchParams.get("redirect_uri"), fresh.searchParams.get("redirect_uri"), "a retry keeps the same redirect address");
  assert.notEqual(stale.searchParams.get("state"), fresh.searchParams.get("state"));
  assert.notEqual(stale.searchParams.get("code_challenge"), fresh.searchParams.get("code_challenge"), "each attempt has its own PKCE verifier");
});
