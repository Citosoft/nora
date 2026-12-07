export type ExternalSecretProviderKind = "onepassword" | "env";

export interface ExternalSecretProviderConfig {
  id: string;
  kind: ExternalSecretProviderKind;
  label: string;
  enabled: boolean;
  /** Optional default vault (1Password) or variable prefix (env). */
  vault?: string;
  /** Optional explicit CLI path (e.g. /opt/homebrew/bin/op). */
  executablePath?: string;
}

export interface ExternalSecretReference {
  /** Environment-variable-style secret name exposed to agents and provider instances (e.g. GITHUB_TOKEN). */
  name: string;
  purpose: string;
  providerId: string;
  /** Provider-specific reference (e.g. `op://Vault/Item/field` for 1Password, or `HOST_VAR` for env). */
  reference: string;
  /** Workspace ID or null for everywhere. */
  projectId: string | null;
}

export interface ExternalSecretsSettings {
  providers: ExternalSecretProviderConfig[];
  references: ExternalSecretReference[];
}
