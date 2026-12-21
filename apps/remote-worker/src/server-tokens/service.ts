import { SERVER_TOKEN_LIMITS, SERVER_TOKEN_TYPE } from "@shared/org-server/constants";
import { publicJwkFromPrivate, signServerToken } from "@shared/org-server/serverTokenCodec";
import { DirectoryFailure } from "../errors/directoryFailure";
import type { ServerTokenService, ServerTokenServiceDeps } from "../types/serverTokens.types";

/**
 * Issues tokens that prove a Nora account to one org server. The audience is deliberately not logged, so Nora Cloud
 * does not accumulate a list of self-hosted servers.
 */
export function createServerTokenService(deps: ServerTokenServiceDeps): ServerTokenService {
  const { issuer, signingKey } = deps;
  return {
    async issue(userId, audience) {
      if (signingKey === null) throw new DirectoryFailure("internal", "Server sign-in is not configured.");
      const profile = await deps.profiles.get(userId);
      const issuedAt = Math.floor(deps.clock.now().getTime() / 1000);
      const expiresAt = issuedAt + SERVER_TOKEN_LIMITS.lifetimeSeconds;
      const token = await signServerToken(signingKey, {
        iss: issuer,
        sub: userId,
        aud: audience,
        iat: issuedAt,
        exp: expiresAt,
        typ: SERVER_TOKEN_TYPE,
        // Unverified addresses are withheld so an org cannot be joined by claiming someone else's email domain.
        email: profile.emailVerified ? profile.email : null,
        emailVerified: profile.emailVerified && profile.email !== null,
        name: profile.name
      });
      return { token, expiresAt: new Date(expiresAt * 1000).toISOString() };
    },
    jwks() {
      return signingKey === null ? null : { keys: [publicJwkFromPrivate(signingKey)] };
    }
  };
}
