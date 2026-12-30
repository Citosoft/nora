import { safeStorage } from "electron";
import { createKeychainSecretCodecs } from "@main/helpers/keychainCodecs";

const electronSecretCodecs = createKeychainSecretCodecs(safeStorage);

/** Encrypts secrets at rest with the OS keychain via Electron's safeStorage, storing them as given where it cannot. */
export const safeStorageSecretCodec = electronSecretCodecs.standard;

/** A codec that refuses to store plaintext or to use Linux's `basic_text` backend; see `createKeychainSecretCodecs`. */
export const createKeychainOnlyCodec = electronSecretCodecs.strict;
