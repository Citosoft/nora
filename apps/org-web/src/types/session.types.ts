import type { ServerTokenSession } from "@shared/types/org-server/client.types";

/** The signed-in Clerk session. `clerkToken` is sent only to Nora's token issuer, never to the org server. */
export interface WebSession extends ServerTokenSession {
  clerkToken(): Promise<string | null>;
}
