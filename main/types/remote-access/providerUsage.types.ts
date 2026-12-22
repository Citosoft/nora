import type { ToolUsageInfo } from "@shared/appTypes";
import type { ProviderKind } from "@shared/types/provider/providerKind.types";

/** Plan usage for one provider; null when it is not installed or does not report usage. */
export type ProviderUsageReader = (kind: ProviderKind) => Promise<ToolUsageInfo | null>;

export interface ProviderUsageReaderDeps {
  read: ProviderUsageReader;
  now(): number;
  maxAgeMs: number;
  /** Longest a phone waits for one provider. */
  waitMs: number;
}
