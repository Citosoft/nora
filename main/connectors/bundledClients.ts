import { BUNDLED_CLIENT_FAMILIES, bundledFamilyFor } from "@shared/connectors/bundledClients";
import type { BundledOAuthClient } from "@shared/types/connectors/bundledClients.types";
import { readOAuthConfigValue } from "@main/helpers/oauthBuildConfig";
import type { OAuthBuildConfigKey } from "@main/types/oauthBuildConfig.types";

/** Where each family's client lives in the build configuration; ids match `scripts/bundledOAuthClients.mjs`. */
const CLIENT_KEYS: Readonly<Record<string, { clientId: OAuthBuildConfigKey; clientSecret: OAuthBuildConfigKey }>> = {
  google: { clientId: "NORA_GOOGLE_CLIENT_ID", clientSecret: "NORA_GOOGLE_CLIENT_SECRET" }
};

function clientOf(familyId: string): BundledOAuthClient | null {
  const keys = CLIENT_KEYS[familyId];
  const clientId = keys && readOAuthConfigValue(keys.clientId).trim();
  const clientSecret = keys && readOAuthConfigValue(keys.clientSecret).trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** The client this build supplies for a server, when it has one; a connector's own client always takes precedence over it. */
export function bundledClientFor(url: string): BundledOAuthClient | null {
  const family = bundledFamilyFor(url);
  return family ? clientOf(family.id) : null;
}

/** Ids of the families this build supplies a client for. */
export function availableBundledFamilies(): string[] {
  return BUNDLED_CLIENT_FAMILIES.filter((family) => clientOf(family.id)).map((family) => family.id);
}
