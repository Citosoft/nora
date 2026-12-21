import type { OrgServerErrorCode } from "@shared/types/org-server/activity.types";
import type { OrgServerFailure } from "@main/types/org-server/orgServer.types";

/** An org server refused a request (`code` set) or could not be used at all (`code` null). Messages are user-facing. */
export class OrgServerError extends Error implements OrgServerFailure {
  constructor(readonly code: OrgServerErrorCode | null, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "OrgServerError";
  }
}

/** Turns anything thrown by org work into a failure the renderer can show. */
export function orgServerFailure(error: unknown, fallback: string): OrgServerFailure {
  if (error instanceof OrgServerError) return { code: error.code, message: error.message };
  return { code: null, message: error instanceof Error && error.message ? error.message : fallback };
}
