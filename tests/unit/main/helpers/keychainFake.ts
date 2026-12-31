import type { KeychainStorage } from "@main/types/secretEncryption.types";

/** Stands in for Electron's safeStorage: "encrypts" reversibly, and can be made unavailable or switched to Linux's basic_text. */
export function fakeKeychain(): KeychainStorage & { available: boolean; backend: string } {
  return {
    available: true,
    backend: "gnome_libsecret",
    isEncryptionAvailable() { return this.available; },
    encryptString: (plainText) => Buffer.from(`sealed:${plainText}`),
    decryptString(encrypted) {
      const text = encrypted.toString("utf8");
      if (!text.startsWith("sealed:")) throw new Error("Error while decrypting the ciphertext provided to safeStorage.decryptString.");
      return text.slice("sealed:".length);
    },
    getSelectedStorageBackend() { return this.backend; }
  };
}
