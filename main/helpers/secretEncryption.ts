import { safeStorage } from "electron";
import { createKeychainSecretCodecs } from "@main/helpers/keychainCodecs";
import type { SecretCodecs } from "@main/types/secretEncryption.types";

/** The desktop's codecs, backed by Electron. The runtime takes these as an option so it can run without Electron. */
export const electronSecretCodecs: SecretCodecs = createKeychainSecretCodecs(safeStorage);

/** A codec that refuses to store plaintext or to use Linux's `basic_text` backend; see `createKeychainSecretCodecs`. */
export const createKeychainOnlyCodec = electronSecretCodecs.strict;
