/** Turns a secret into its at-rest form and back; injected so stores can be tested without the OS keychain. */
export interface SecretCodec {
  encrypt(secret: string): string;
  decrypt(stored: string): string;
}
/** The desktop's two codecs: one that encrypts where it can, and one that refuses to store plaintext. */
export interface SecretCodecs {
  /** Encrypts where the host can, and otherwise stores the secret as given. */
  standard: SecretCodec;
  /** For secrets that must never rest in plaintext: throws these messages instead of degrading. */
  strict(messages: KeychainCodecMessages): SecretCodec;
}
/** What a keychain-only codec tells the user when it refuses, in the words of the feature that owns the secret. */
export interface KeychainCodecMessages {
  /** No OS keychain can encrypt right now. */
  unavailable: string;
  /** A stored value cannot be read until the keychain is unlocked. */
  locked: string;
  /** The keychain is open but the stored value no longer decrypts. */
  unreadable: string;
}
/** The part of the OS keychain the desktop codecs use: Electron's `safeStorage`. */
export interface KeychainStorage {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
  /** Only meaningful on Linux, where `basic_text` means no keyring is protecting the key. */
  getSelectedStorageBackend(): string;
}
