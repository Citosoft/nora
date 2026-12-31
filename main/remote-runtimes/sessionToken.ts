import { z } from "zod";
import type { AccountSession } from "@main/types/account/session.types";
import { createServerTokenCache } from "@shared/org-server/serverTokenCache";

const AUDIENCE = "remote-runtimes";
/** Leaves time for a request to cross a slow relay before the token expires. */
const REFRESH_MARGIN_MS = 20_000;
const claimsSchema = z.object({ exp: z.number().positive() });

/** Reads when a token expires without trusting it; the computer receiving it verifies the signature. */
function expiry(token: string): string {
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")));
  return new Date(claims.exp * 1000).toISOString();
}

/** Minting asks the sign-in service every time, so one session token is shared by the requests made while it lasts. */
export function createSessionTokens(mint: (session: AccountSession, signal: AbortSignal) => Promise<string>, now: () => number): (session: AccountSession) => Promise<string> {
  let current: AccountSession | null = null;
  const cache = createServerTokenCache<AccountSession>({ session: () => current, now, refreshMarginMs: REFRESH_MARGIN_MS,
    async issue(session, _audience, signal) { const token = await mint(session, signal); return { token, expiresAt: expiry(token) }; } });
  return (session) => {
    if (current?.userId !== session.userId || current.sessionId !== session.sessionId) cache.clear();
    current = session;
    return cache.token(AUDIENCE, new AbortController().signal);
  };
}
