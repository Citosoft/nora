import type { ProviderKind } from "@shared/types/provider/providerKind.types";

/**
 * A named global account profile (e.g. "Work", "Client A") that groups isolated logins and env overrides
 * across one or more installed coding-agent providers. The built-in "local" profile represents Personal.
 */
export interface ProviderProfileConfig {
  /** Stable lowercase slug (e.g. "work"). Never "local" or "default". */
  id: string;
  /** User-facing profile name shown in Settings and the model picker (e.g. "Work"). */
  label: string;
  /** Provider kinds included in this profile (e.g. ["claude", "codex"]). Empty means all installed providers. */
  providers: ProviderKind[];
  /** Shared non-secret environment variables injected for every provider in this profile. */
  env: Record<string, string>;
  /** Optional map of env var name -> Vault or external secret name resolved at launch time. */
  secretEnv?: Record<string, string>;
}
