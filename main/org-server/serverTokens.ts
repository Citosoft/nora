import { SERVER_TOKEN_LIMITS } from "@shared/org-server/constants";
import type { AccountSession } from "@main/types/account/session.types";
import type { ServerTokenCache, ServerTokenCacheOptions } from "@main/types/org-server/orgServer.types";

const ISSUE_TIMEOUT_MS = 20_000;
const REFRESH_MARGIN_MS = SERVER_TOKEN_LIMITS.refreshBeforeExpirySeconds * 1000;

type Entry = { token: string; expiresAtMs: number } | { pending: Promise<string> };

const cacheKey = (session: AccountSession, audience: string): string => `${session.userId}\n${session.sessionId}\n${audience}`;

/**
 * Tokens are bound to one server (`aud`) and the signed-in session, so they are cached by both and dropped when the
 * session changes. Concurrent callers share one request; it runs on its own timeout so one caller's abort cannot fail
 * the others.
 */
export function createServerTokenCache(options: ServerTokenCacheOptions): ServerTokenCache {
  const entries = new Map<string, Entry>();

  const issue = (session: AccountSession, audience: string, key: string): Promise<string> => {
    const pending = options.issue(session, audience, AbortSignal.timeout(ISSUE_TIMEOUT_MS)).then(
      ({ token, expiresAt }) => {
        const expiresAtMs = Date.parse(expiresAt);
        if (entries.get(key) === entry) entries.set(key, { token, expiresAtMs: Number.isFinite(expiresAtMs) ? expiresAtMs : 0 });
        return token;
      },
      (error: unknown) => { if (entries.get(key) === entry) entries.delete(key); throw error; }
    );
    const entry: Entry = { pending };
    entries.set(key, entry);
    return pending;
  };

  return {
    async token(audience, signal) {
      const session = options.session();
      if (!session) throw new Error("Sign in to Nora to use organisations.");
      const key = cacheKey(session, audience);
      const entry = entries.get(key);
      const shared = entry === undefined ? issue(session, audience, key)
        : "pending" in entry ? entry.pending
        : entry.expiresAtMs - options.now() > REFRESH_MARGIN_MS ? Promise.resolve(entry.token)
        : issue(session, audience, key);
      signal.throwIfAborted();
      return await new Promise<string>((resolve, reject) => {
        const abort = (): void => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        shared.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
      });
    },
    invalidate(audience, token) {
      for (const [key, entry] of entries) {
        if (key.endsWith(`\n${audience}`) && "token" in entry && entry.token === token) entries.delete(key);
      }
    },
    clear() { entries.clear(); }
  };
}
