import { createOrgServerClient } from "@shared/org-server/client";
import { SERVER_TOKEN_LIMITS } from "@shared/org-server/constants";
import { createServerTokenCache } from "@shared/org-server/serverTokenCache";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { WebSession } from "@/types/session.types";
import { issueWebServerToken } from "./serverSignIn";

/** Calls this page's own org server as `session`. Server tokens stay in memory and go when the client does. */
export function createWebOrgClient(origin: string, issuer: string, session: WebSession): OrgServerClient {
  return createOrgServerClient({
    origin,
    // Wrapped because browsers refuse `fetch` called as a method of another object.
    fetch: (input, init) => fetch(input, init),
    tokens: createServerTokenCache<WebSession>({
      session: () => session,
      issue: (current, audience, signal) => issueWebServerToken(issuer, current, audience, signal),
      now: Date.now,
      refreshMarginMs: SERVER_TOKEN_LIMITS.browserRefreshBeforeExpirySeconds * 1000
    })
  });
}
