import type { IdSource } from "../types/core.types";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** URL-safe random text from WebCrypto, available on every supported runtime. */
export function randomToken(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let result = "";
  for (const byte of bytes) result += ALPHABET[byte % 64];
  return result;
}

export const randomIds: IdSource = { next: (prefix) => `${prefix}_${randomToken(22)}` };

/** Invite codes carry 32 characters (192 bits) of randomness; only their hash is stored. */
export function randomInviteCode(): string {
  return randomToken(32);
}
