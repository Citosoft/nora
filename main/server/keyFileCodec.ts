import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isNodeError } from "@main/nodeErrors";
import type { SecretCodec, SecretCodecs } from "@main/types/secretEncryption.types";

const PREFIX = "key:v1:";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Never replaces an existing key: everything saved under it would become unreadable. */
function loadOrCreateKey(file: string): Buffer {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  try { writeFileSync(file, randomBytes(KEY_BYTES), { mode: 0o600, flag: "wx" }); }
  catch (error) { if (!isNodeError(error) || error.code !== "EEXIST") throw error; }
  const key = readFileSync(file);
  if (key.byteLength !== KEY_BYTES) throw new Error(`The server's key file is damaged: ${file}`);
  chmodSync(file, 0o600);
  return key;
}

/**
 * Protects a server's secrets, which has no system keychain, with a key only the service user can read. This keeps them out
 * of backups and copied files; it does not protect them from someone who can already act as that user.
 */
export function createKeyFileCodecs(file: string): SecretCodecs {
  const key = loadOrCreateKey(file);
  const encrypt = (secret: string): string => {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
    return `${PREFIX}${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64")}`;
  };
  const decrypt = (stored: string): string => {
    const sealed = Buffer.from(stored.slice(PREFIX.length), "base64");
    const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAuthTag(sealed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(sealed.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  };
  const standard: SecretCodec = {
    encrypt: (secret) => secret ? encrypt(secret) : secret,
    decrypt(stored) {
      if (!stored.startsWith(PREFIX)) return stored;
      try { return decrypt(stored); } catch { return ""; }
    }
  };
  return { standard, strict: ({ unreadable }) => ({
    encrypt,
    decrypt(stored) {
      if (!stored.startsWith(PREFIX)) throw new Error(unreadable);
      try { return decrypt(stored); } catch { throw new Error(unreadable); }
    }
  }) };
}
