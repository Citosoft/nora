import type { BundledClientFamily } from "@shared/types/connectors/bundledClients.types";

/**
 * Service families Nora can supply an OAuth client for. Whether it has one depends on the build: release builds receive the client
 * from the environment (`scripts/bundledOAuthClients.mjs`), so no credentials live in the repository. Google's Workspace servers
 * share one client, its secret being one Google documents as non-confidential for installed apps.
 */
export const BUNDLED_CLIENT_FAMILIES: readonly BundledClientFamily[] = [
  { id: "google", matches: (url) => { try { return new URL(url).hostname.endsWith(".googleapis.com"); } catch { return false; } } }
];

/** The family Nora could supply a client for, when the server belongs to one. */
export function bundledFamilyFor(url: string, families: readonly BundledClientFamily[] = BUNDLED_CLIENT_FAMILIES): BundledClientFamily | undefined {
  return families.find((family) => family.matches(url));
}

/** Whether the build can supply a client for this server; `available` lists the family ids this build has credentials for. */
export function hasBundledClient(url: string, available: readonly string[], families: readonly BundledClientFamily[] = BUNDLED_CLIENT_FAMILIES): boolean {
  const family = bundledFamilyFor(url, families);
  return !!family && available.includes(family.id);
}
