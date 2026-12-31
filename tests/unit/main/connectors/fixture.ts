import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type test from "node:test";
import { openConnectorStore } from "@main/connectors/store";
import type { SecretCodec } from "@main/types/secretEncryption.types";
import type { ConnectorStore, ConnectorStoreOptions } from "@main/types/connectors/connectors.types";
import { createKeychainSecretCodecs } from "@main/helpers/keychainCodecs";
import { fakeKeychain } from "../helpers/keychainFake";

/** Marks values as "encrypted" so tests can see secrets never reach the file in the clear. */
export const testCodec: SecretCodec = {
  encrypt: (secret) => `enc:${Buffer.from(secret).toString("base64")}`,
  decrypt: (stored) => stored.startsWith("enc:") ? Buffer.from(stored.slice(4), "base64").toString("utf8") : ""
};

export function storeFixture(t: test.TestContext, options: Omit<ConnectorStoreOptions, "path"> = { codec: testCodec }): { store: ConnectorStore; path: string; reopen(): ConnectorStore } {
  const directory = mkdtempSync(join(tmpdir(), "nora-connectors-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, "connectors.json");
  return { store: openConnectorStore({ path, ...options }), path, reopen: () => openConnectorStore({ path, ...options }) };
}

export const GOOGLE_MESSAGES = { unavailable: "Enable system keychain storage before connecting a Google account.",
  locked: "Unlock the system keychain to use your Google connector.", unreadable: "Sign in to your Google connector again to renew its credentials." };

/** The desktop's codecs over a fake keychain, wired as the native runtime wires them. */
export function keychainStoreOptions(): { keychain: ReturnType<typeof fakeKeychain>; options: Omit<ConnectorStoreOptions, "path"> } {
  const keychain = fakeKeychain();
  const { standard, strict } = createKeychainSecretCodecs(keychain, "linux");
  return { keychain, options: { codec: standard, strictCodecs: { google: strict(GOOGLE_MESSAGES) } } };
}

export async function until(check: () => boolean, label: string, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
