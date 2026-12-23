import { useAuth } from "@clerk/react";
import { useMemo, useRef } from "react";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import { createWebOrgClient } from "@/logic/orgClient";

/** A client for the signed-in session, or null when signed out. A new session gets a new client and fresh tokens. */
export function useOrgClient(tokenIssuer: string): OrgServerClient | null {
  const { userId, sessionId, getToken } = useAuth();
  const latestGetToken = useRef(getToken);
  latestGetToken.current = getToken;
  return useMemo(() => userId && sessionId
    ? createWebOrgClient(window.location.origin, tokenIssuer, { userId, sessionId, clerkToken: () => latestGetToken.current() })
    : null, [tokenIssuer, userId, sessionId]);
}
