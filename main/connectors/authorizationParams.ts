import { bundledFamilyFor } from "@shared/connectors/bundledClients";
import { galleryEntryForUrl } from "@shared/connectors/gallery";

/**
 * Provider-specific additions to an authorization request. Google issues a refresh token only when asked for offline access with
 * a consent prompt; without one the sign-in would last an hour. Google's servers also advertise every scope their tools accept,
 * which the MCP SDK requests whenever a sign-in starts without an explicit scope (for example after a refused request), so the
 * gallery's pinned scope replaces whatever the SDK chose on every Google sign-in.
 */
export function withProviderAuthorizationParams(authorizationUrl: URL, serverUrl: string): URL {
  if (bundledFamilyFor(serverUrl)?.id !== "google") return authorizationUrl;
  const url = new URL(authorizationUrl);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  const scope = galleryEntryForUrl(serverUrl)?.scope;
  if (scope) url.searchParams.set("scope", scope);
  return url;
}
