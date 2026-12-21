import { bundledFamilyFor } from "@shared/connectors/bundledClients";

/**
 * Provider-specific additions to an authorization request. Google issues a refresh token only when asked for offline access with
 * a consent prompt; without one the sign-in would last an hour.
 */
export function withProviderAuthorizationParams(authorizationUrl: URL, serverUrl: string): URL {
  if (bundledFamilyFor(serverUrl)?.id !== "google") return authorizationUrl;
  const url = new URL(authorizationUrl);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  return url;
}
