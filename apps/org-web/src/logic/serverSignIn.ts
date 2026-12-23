import { SERVER_TOKEN_ROUTE } from "@shared/org-server/constants";
import { OrgServerError } from "@shared/org-server/clientErrors";
import { issueServerTokenResponseSchema } from "@shared/org-server/serverTokens";
import type { IssueServerTokenResponse } from "@shared/types/org-server/serverTokens.types";
import type { WebSession } from "@/types/session.types";

/** Exchanges the Clerk session for a short-lived token that only works on `audience`, which must be this page's origin. */
export async function issueWebServerToken(issuer: string, session: WebSession, audience: string, signal: AbortSignal): Promise<IssueServerTokenResponse> {
  const clerkToken = await session.clerkToken();
  if (clerkToken === null) throw new OrgServerError("unauthenticated", "Your sign-in has expired. Sign in again.");
  let response: Response;
  try {
    response = await fetch(new URL(SERVER_TOKEN_ROUTE, issuer), {
      method: "POST",
      headers: { Authorization: `Bearer ${clerkToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ audience }),
      signal
    });
  } catch (error) {
    signal.throwIfAborted();
    throw new OrgServerError(null, "Could not reach Nora sign-in. Check your connection and try again.", { cause: error });
  }
  if (response.status === 401) throw new OrgServerError("unauthenticated", "Your sign-in has expired. Sign in again.");
  const body = response.ok ? issueServerTokenResponseSchema.safeParse(await response.json().catch(() => null)) : null;
  if (!body?.success) throw new OrgServerError(null, "Nora could not sign you in to this server. Try again shortly.");
  return body.data;
}
