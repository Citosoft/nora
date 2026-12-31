import assert from "node:assert/strict";
import test from "node:test";
import { createKeychainSecretCodecs } from "@main/helpers/keychainCodecs";
import { fakeKeychain } from "./keychainFake";

const MESSAGES = { unavailable: "turn on the keychain", locked: "unlock the keychain", unreadable: "sign in again" };

test("the strict codec refuses to store plaintext when the keychain cannot encrypt", () => {
  const keychain = fakeKeychain();
  const { standard, strict } = createKeychainSecretCodecs(keychain, "darwin");
  keychain.available = false;
  assert.throws(() => strict(MESSAGES).encrypt("token"), /turn on the keychain/);
  assert.equal(standard.encrypt("token"), "token", "the standard codec still degrades to plaintext");
});

test("the strict codec refuses Linux's basic_text backend, which protects nothing", () => {
  const keychain = fakeKeychain();
  keychain.backend = "basic_text";
  assert.throws(() => createKeychainSecretCodecs(keychain, "linux").strict(MESSAGES).encrypt("token"), /turn on the keychain/);
  assert.match(createKeychainSecretCodecs(keychain, "linux").standard.encrypt("token"), /^enc:v1:/);
  keychain.backend = "gnome_libsecret";
  assert.match(createKeychainSecretCodecs(keychain, "linux").strict(MESSAGES).encrypt("token"), /^enc:v1:/);
});

test("the strict codec reads values the standard codec encrypted, so existing sign-ins survive", () => {
  const { standard, strict } = createKeychainSecretCodecs(fakeKeychain(), "darwin");
  assert.equal(strict(MESSAGES).decrypt(standard.encrypt("token")), "token");
});

test("the strict codec tells plaintext and damaged values apart from a locked keychain", () => {
  const keychain = fakeKeychain();
  const { strict } = createKeychainSecretCodecs(keychain, "darwin");
  const codec = strict(MESSAGES);
  const sealed = codec.encrypt("token");
  assert.throws(() => codec.decrypt("{\"tokens\":{}}"), /sign in again/, "a value saved unencrypted needs a new sign-in");
  assert.throws(() => codec.decrypt(`enc:v1:${Buffer.from("garbage").toString("base64")}`), /sign in again/);
  keychain.available = false;
  assert.throws(() => codec.decrypt(sealed), /unlock the keychain/);
});
