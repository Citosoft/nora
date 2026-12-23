import type { InvitePreview } from "@shared/types/org-server/organizations.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";

/** How an invite's role reads in a sentence: "join as a builder". */
export const INVITE_ROLE_PHRASES: Readonly<Record<OrgRole, string>> = {
  owner: "an owner",
  admin: "an admin",
  builder: "a builder",
  member: "a member"
};

/** Why an invite cannot be used and what to do about it. */
export const INVITE_PROBLEM_MESSAGES: Readonly<Record<Exclude<InvitePreview["status"], "valid">, string>> = {
  expired: "This invite has expired. Ask the person who sent it for a new one.",
  revoked: "This invite has been withdrawn. Ask the person who sent it for a new one.",
  "used-up": "This invite has already been used as many times as allowed. Ask for a new one.",
  invalid: "This invite link isn't valid. Check you copied the whole link."
};
