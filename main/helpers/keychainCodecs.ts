import type { KeychainCodecMessages, KeychainStorage, SecretCodec, SecretCodecs } from "@main/types/secretEncryption.types";

const ENCRYPTED_SECRET_PREFIX = "enc:v1:";

/**
 * Secret codecs over the OS keychain (Electron's safeStorage on the desktop). Takes the storage as a port so the rules can be
 * tested without Electron.
 */
export function createKeychainSecretCodecs(storage: KeychainStorage, platform: NodeJS.Platform = process.platform): SecretCodecs {
  const seal = (secret: string): string => `${ENCRYPTED_SECRET_PREFIX}${storage.encryptString(secret).toString("base64")}`;
  /** Linux falls back to a hardcoded key ("basic_text") when no keyring is running, which protects nothing. */
  const keychainEncrypts = (): boolean => storage.isEncryptionAvailable()
    && !(platform === "linux" && storage.getSelectedStorageBackend() === "basic_text");

  /**
   * Where the platform offers no encryption the secret is stored as given, and an encrypted value that can no longer be
   * decrypted reads back as empty.
   */
  const standard: SecretCodec = {
    encrypt: (secret) => !secret || !storage.isEncryptionAvailable() ? secret : seal(secret),
    decrypt(secret) {
      if (!secret.startsWith(ENCRYPTED_SECRET_PREFIX)) return secret;
      const encoded = secret.slice(ENCRYPTED_SECRET_PREFIX.length);
      if (!encoded || !storage.isEncryptionAvailable()) return "";
      try { return storage.decryptString(Buffer.from(encoded, "base64")); } catch { return ""; }
    }
  };

  /**
   * For secrets that must never rest in plaintext: the key lives in the OS keychain (macOS Keychain, Windows DPAPI, the Linux
   * Secret Service or KWallet), and encrypting or decrypting without one throws instead of degrading.
   */
  const strict = (messages: KeychainCodecMessages): SecretCodec => ({
    encrypt(secret) {
      if (!keychainEncrypts()) throw new Error(messages.unavailable);
      return seal(secret);
    },
    decrypt(stored) {
      // A value without the prefix was never encrypted (saved before this secret required the keychain), so it cannot be trusted.
      if (!stored.startsWith(ENCRYPTED_SECRET_PREFIX)) throw new Error(messages.unreadable);
      if (!storage.isEncryptionAvailable()) throw new Error(messages.locked);
      try { return storage.decryptString(Buffer.from(stored.slice(ENCRYPTED_SECRET_PREFIX.length), "base64")); }
      catch { throw new Error(messages.unreadable); }
    }
  });

  return { standard, strict };
}
