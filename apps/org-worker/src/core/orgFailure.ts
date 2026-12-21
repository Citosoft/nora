import type { OrgServerErrorCode } from "@shared/types/org-server/activity.types";

/** An expected failure with a user-meaningful message. Anything else is reported as a generic internal error. */
export class OrgFailure extends Error {
  readonly code: OrgServerErrorCode;

  constructor(code: OrgServerErrorCode, message: string) {
    super(message);
    this.name = "OrgFailure";
    this.code = code;
  }
}
