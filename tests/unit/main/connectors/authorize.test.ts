import { authorizeConnector } from "@main/connectors/authorize";
import { ConnectorOAuthClient } from "@main/connectors/oauthClient";
import type { ConnectorSecrets, ConnectorStore, StoredConnector } from "@main/types/connectors/connectors.types";
import assert from "node:assert/strict";
import test from "node:test";
import { startFakeMcpServer } from "./fakeMcpServer";

/** Just the secrets part of the store, which is all the OAuth client reads and writes. */
function memoryStore(): { store: ConnectorStore; secrets: ConnectorSecrets } {
  const secrets: ConnectorSecrets = {};
  return { secrets, store: { secrets: () => secrets, updateSecrets: (_id: string, patch: ConnectorSecrets) => { Object.assign(secrets, patch); } } as unknown as ConnectorStore };
}

async function signInTo(url: string, hints: { unchallengedSignIn?: boolean }) {
  const { store, secrets } = memoryStore();
  const connector = { id: "c", name: "Fake", url, auth: { kind: "oauth" } } as unknown as StoredConnector;
  const opened: string[] = [];
  let resolveCode: (code: string) => void = () => undefined;
  const code = new Promise<string>((resolve) => { resolveCode = resolve; });
  const client = new ConnectorOAuthClient(store, connector, { redirectUrl: "http://127.0.0.1:45999/callback", openAuthorization: async (authorizationUrl) => {
    opened.push(authorizationUrl.href);
    // The fake authorization server approves at once and redirects back with a code.
    const reply = await fetch(authorizationUrl, { redirect: "manual" });
    resolveCode(new URL(reply.headers.get("location") ?? "").searchParams.get("code") ?? "");
  } });
  await authorizeConnector(url, client, code, AbortSignal.timeout(10_000), fetch, hints);
  return { opened, secrets };
}

test("a server that never challenges the connection signs in from its OAuth metadata when the gallery says so", async (t) => {
  const upstream = await startFakeMcpServer({ auth: "oauth", openHandshake: true });
  t.after(() => upstream.close());
  const { opened, secrets } = await signInTo(upstream.url, { unchallengedSignIn: true });
  assert.equal(opened.length, 1, "exactly one sign-in page is opened");
  assert.ok(secrets.tokens?.tokens.access_token, "the tokens from the code exchange are saved");
});

test("without the hint, a server that never challenges is left alone", async (t) => {
  const upstream = await startFakeMcpServer({ auth: "oauth", openHandshake: true });
  t.after(() => upstream.close());
  const { opened, secrets } = await signInTo(upstream.url, {});
  assert.deepEqual(opened, []);
  assert.equal(secrets.tokens, undefined);
});

test("a server that challenges the connection still opens one sign-in page", async (t) => {
  const upstream = await startFakeMcpServer({ auth: "oauth" });
  t.after(() => upstream.close());
  const { opened, secrets } = await signInTo(upstream.url, { unchallengedSignIn: true });
  assert.equal(opened.length, 1, "a second refused request in the same attempt does not open another page");
  assert.ok(secrets.tokens?.tokens.access_token);
});
