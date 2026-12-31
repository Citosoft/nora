import type { ProviderBinding } from "./contracts.types";

/** A device or model the user tagged in a message. It carries the exact ID, so nobody has to guess what a name means. */
export type ComposerTag =
  | { kind: "device"; name: string; deviceId: string }
  | { kind: "model"; name: string; providerKind: ProviderBinding["kind"]; instanceId: string; modelId: string };
export interface ComposerTagMatch { index: number; source: string; tag: ComposerTag }
