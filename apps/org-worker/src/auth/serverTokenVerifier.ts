import { verifyServerToken } from "@shared/org-server/serverTokenCodec";
import type { ServerTokenPublicJwk } from "@shared/types/org-server/serverTokens.types";
import type { ServerTokenVerifierDeps, TokenVerifier } from "../types/auth.types";

/** Cached keys are refreshed after this long, so a rotated key is picked up without a redeploy. */
const KEYS_MAX_AGE_MS = 10 * 60 * 1000;
/** An unknown key ID triggers a refetch at most this often, so bad tokens cannot hammer the issuer. */
const UNKNOWN_KEY_REFETCH_MS = 60 * 1000;

const BEARER_PATTERN = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

export function extractBearerToken(header: string | null): string | null {
  if (header === null || header.length > 4200) return null;
  return BEARER_PATTERN.exec(header)?.[1] ?? null;
}

/** Verifies Nora server tokens against the issuer's published keys. Works on any runtime with WebCrypto and fetch. */
export function createServerTokenVerifier(deps: ServerTokenVerifierDeps): TokenVerifier {
  let keys: readonly ServerTokenPublicJwk[] = [];
  let fetchedAt = Number.NEGATIVE_INFINITY;

  async function refresh(): Promise<void> {
    keys = (await deps.fetchJwks()).keys;
    fetchedAt = deps.clock.now().getTime();
  }

  async function verifyWith(token: string) {
    return verifyServerToken(token, { keys, issuer: deps.issuer, audience: deps.audience, now: deps.clock.now() });
  }

  return {
    async verify(token) {
      try {
        if (deps.clock.now().getTime() - fetchedAt > KEYS_MAX_AGE_MS) await refresh();
        let result = await verifyWith(token);
        if (!result.ok && result.reason === "unknown-key" && deps.clock.now().getTime() - fetchedAt > UNKNOWN_KEY_REFETCH_MS) {
          await refresh();
          result = await verifyWith(token);
        }
        if (!result.ok) return null;
        const { claims } = result;
        return { userId: claims.sub, email: claims.email, emailVerified: claims.emailVerified, name: claims.name };
      } catch {
        return null;
      }
    }
  };
}
