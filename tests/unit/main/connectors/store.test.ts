import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import test from "node:test";
import { GOOGLE_MESSAGES, keychainStoreOptions, storeFixture } from "./fixture";
import { openConnectorStore } from "@main/connectors/store";
import type { StoredConnector } from "@main/types/connectors/connectors.types";
import { CONNECTOR_ACCESS_ALL } from "@shared/connectors/access";

const linear: StoredConnector = { id: "7f0c1e1a-3c1b-4c55-9a59-6f1f6e1f2a01", name: "Linear", serverName: "linear",
  url: "https://mcp.linear.app/mcp", enabled: true, auth: { kind: "oauth" }, access: CONNECTOR_ACCESS_ALL };

test("connectors persist with their secrets encrypted, never in the clear", (t) => {
  const { store, path, reopen } = storeFixture(t);
  store.add(linear, {});
  store.updateSecrets(linear.id, { tokens: { tokens: { access_token: "secret-access", token_type: "Bearer", refresh_token: "secret-refresh" }, savedAt: 1 } });
  const discovery = { authorizationServerUrl: "https://auth.example.com", resourceMetadataUrl: "https://mcp.example.com/auth/resource",
    resourceMetadata: { resource: linear.url, authorization_servers: ["https://auth.example.com"] } };
  store.updateSecrets(linear.id, { discovery });
  const file = readFileSync(path, "utf8");
  assert.doesNotMatch(file, /secret-access|secret-refresh/);
  const reopened = reopen();
  assert.deepEqual(reopened.list(), [linear]);
  assert.equal(reopened.secrets(linear.id).tokens?.tokens.access_token, "secret-access");
  assert.deepEqual(reopened.secrets(linear.id).discovery, discovery, "refresh can find the same authorization server after restarting");
});

test("a patch merges secrets and removes the ones set to undefined", (t) => {
  const { store } = storeFixture(t);
  store.add({ ...linear, auth: { kind: "oauth", clientId: "mine" } }, { clientSecret: "shh" });
  store.updateSecrets(linear.id, { tokens: { tokens: { access_token: "a", token_type: "Bearer" }, savedAt: 1 } });
  assert.equal(store.secrets(linear.id).clientSecret, "shh");
  store.updateSecrets(linear.id, { tokens: undefined });
  assert.deepEqual(store.secrets(linear.id), { clientSecret: "shh" });
  store.update(linear.id, { enabled: false });
  assert.equal(store.get(linear.id)?.enabled, false);
  store.remove(linear.id);
  assert.deepEqual(store.list(), []);
  assert.throws(() => store.update(linear.id, { enabled: true }), /no longer exists/);
});

test("unreadable files and secrets degrade to an empty list or a needed sign-in, not a crash", (t) => {
  const { store, path, reopen } = storeFixture(t);
  store.add(linear, { headerValue: "kept" });
  const parsed = JSON.parse(readFileSync(path, "utf8")) as { connectors: { secrets: string }[] };
  parsed.connectors[0]!.secrets = "not-decryptable";
  writeFileSync(path, JSON.stringify(parsed));
  assert.deepEqual(reopen().secrets(linear.id), {});
  writeFileSync(path, "{ broken");
  assert.deepEqual(reopen().list(), []);
});

test("connectors saved before access existed, or with an unreadable rule, reach every thread", (t) => {
  const { store, path, reopen } = storeFixture(t);
  store.add({ ...linear, access: { workspaces: { kind: "only", ids: ["w"] }, bots: { kind: "all" } } }, {});
  assert.deepEqual(reopen().get(linear.id)?.access.workspaces, { kind: "only", ids: ["w"] });
  const parsed = JSON.parse(readFileSync(path, "utf8")) as { connectors: Record<string, unknown>[] };
  delete parsed.connectors[0]!.access;
  writeFileSync(path, JSON.stringify(parsed));
  assert.deepEqual(reopen().get(linear.id)?.access, CONNECTOR_ACCESS_ALL);
  parsed.connectors[0]!.access = { workspaces: { kind: "only", ids: [] }, bots: { kind: "all" } };
  writeFileSync(path, JSON.stringify(parsed));
  assert.deepEqual(reopen().get(linear.id)?.access, CONNECTOR_ACCESS_ALL);
});

const calendar: StoredConnector = { id: "7f0c1e1a-3c1b-4c55-9a59-6f1f6e1f2a02", name: "Google Calendar", serverName: "google-calendar",
  url: "https://calendarmcp.googleapis.com/mcp/v1", enabled: true, auth: { kind: "oauth" }, access: CONNECTOR_ACCESS_ALL };
const tokens = { tokens: { access_token: "secret-access", token_type: "Bearer", refresh_token: "secret-refresh" }, savedAt: 1 };
const storedSecrets = (path: string): string[] =>
  (JSON.parse(readFileSync(path, "utf8")) as { connectors: { secrets: string }[] }).connectors.map((connector) => connector.secrets);

test("Google connectors keep their secrets through the strict codec; other connectors keep the standard one", (t) => {
  const marking = (label: string) => ({ encrypt: (secret: string) => `${label}:${secret}`,
    decrypt: (stored: string) => stored.startsWith(`${label}:`) ? stored.slice(label.length + 1) : "" });
  const { store, path, reopen } = storeFixture(t, { codec: marking("standard"), strictCodecs: { google: marking("strict"), mail: marking("mail") } });
  store.add(linear, {});
  store.add(calendar, {});
  store.updateSecrets(linear.id, { tokens });
  store.updateSecrets(calendar.id, { tokens, clientSecret: "client-secret" });
  const [linearSecrets, calendarSecrets] = storedSecrets(path);
  assert.match(linearSecrets ?? "", /^standard:/);
  assert.match(calendarSecrets ?? "", /^strict:/);
  const reopened = reopen();
  assert.equal(reopened.secrets(calendar.id).tokens?.tokens.refresh_token, "secret-refresh");
  assert.equal(reopened.secrets(calendar.id).clientSecret, "client-secret");
  assert.equal(reopened.secrets(linear.id).tokens?.tokens.access_token, "secret-access");
});

test("without a secure keychain a Google sign-in is refused instead of saved in plaintext; other connectors are unchanged", (t) => {
  const { keychain, options } = keychainStoreOptions();
  keychain.backend = "basic_text";
  const { store, path } = storeFixture(t, options);
  store.add(calendar, {});
  store.add(linear, {});
  assert.throws(() => store.updateSecrets(calendar.id, { tokens }), /Enable system keychain storage before connecting a Google account/);
  assert.throws(() => store.updateSecrets(calendar.id, { discovery: { authorizationServerUrl: "https://accounts.google.com" } }), /Enable system keychain/);
  store.updateSecrets(linear.id, { tokens });
  assert.doesNotMatch(readFileSync(path, "utf8"), /accounts\.google\.com/);
  assert.equal(store.secrets(linear.id).tokens?.tokens.access_token, "secret-access", "basic_text still serves the standard codec");
  keychain.available = false;
  store.updateSecrets(calendar.id, { tokens: undefined, requiresSignIn: true });
  assert.deepEqual(store.secrets(calendar.id), {}, "a needed sign-in is recorded without a keychain");
});

test("legacy plaintext Google secrets need a new sign-in without breaking the store or other connectors", (t) => {
  const plaintext = { encrypt: (secret: string) => secret, decrypt: (stored: string) => stored };
  const legacy = storeFixture(t, { codec: plaintext });
  legacy.store.add(calendar, {});
  legacy.store.updateSecrets(calendar.id, { tokens });
  legacy.store.add(linear, { headerValue: "kept" });
  assert.match(readFileSync(legacy.path, "utf8"), /secret-refresh/, "an older build saved Google tokens unencrypted");

  const { keychain, options } = keychainStoreOptions();
  const store = openConnectorStore({ path: legacy.path, ...options });
  assert.deepEqual(store.list().map((connector) => connector.id), [calendar.id, linear.id]);
  assert.deepEqual(store.secrets(calendar.id), { requiresSignIn: true });
  assert.equal(store.secretsProblem(calendar.id), GOOGLE_MESSAGES.unreadable);
  assert.equal(store.secrets(linear.id).headerValue, "kept");
  assert.equal(store.secretsProblem(linear.id), undefined);

  store.updateSecrets(calendar.id, { tokens });
  assert.doesNotMatch(storedSecrets(legacy.path)[0] ?? "", /secret-refresh/, "signing in again replaces the plaintext with an encrypted value");
  assert.equal(store.secretsProblem(calendar.id), undefined);
  keychain.available = false;
  assert.deepEqual(store.secrets(calendar.id), { requiresSignIn: true });
  assert.equal(store.secretsProblem(calendar.id), GOOGLE_MESSAGES.locked);
});

test("Google secrets encrypted with the standard codec still read with the keychain, so existing users stay signed in", (t) => {
  const { options } = keychainStoreOptions();
  const before = storeFixture(t, { codec: options.codec });
  before.store.add(calendar, {});
  before.store.updateSecrets(calendar.id, { tokens });
  assert.match(storedSecrets(before.path)[0] ?? "", /^enc:v1:/);
  const store = openConnectorStore({ path: before.path, ...options });
  assert.equal(store.secrets(calendar.id).tokens?.tokens.refresh_token, "secret-refresh");
  assert.equal(store.secretsProblem(calendar.id), undefined);
});
