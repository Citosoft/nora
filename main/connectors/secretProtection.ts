import { bundledFamilyFor } from "@shared/connectors/bundledClients";
import type { ConnectorSecretProtection, ConnectorSecrets } from "@main/types/connectors/connectors.types";

/**
 * Which protection a connector's secrets need. Google's servers are recognised by address, so their secrets are written and read
 * only through the keychain. Mail is recognised by what it saves, so it is known only when writing; mail secrets are read with the
 * standard codec, which also reads the strict codec's values.
 */
export function connectorSecretProtection(url: string, secrets?: ConnectorSecrets): ConnectorSecretProtection {
  if (bundledFamilyFor(url)?.id === "google") return "google";
  return secrets?.imapPassword || secrets?.microsoftCache ? "mail" : "standard";
}
