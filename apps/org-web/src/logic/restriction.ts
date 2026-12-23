import type { OrgDetail } from "@shared/types/org-server/organizations.types";
import type { RestrictionNotice } from "@/types/billing.types";
import { formatDate } from "./dates";

export const isReadOnly = ({ restriction }: OrgDetail): boolean => restriction?.state === "read-only";

/** What to tell this member above every page, or null when billing does not affect them. */
export function restrictionNotice({ restriction, you }: OrgDetail): RestrictionNotice | null {
  if (restriction === undefined) return null;
  const owner = you.role === "owner";
  if (restriction.state === "due") {
    return { title: `This organisation becomes read-only on ${formatDate(restriction.from)}`, detail: "It needs a paid subscription to carry on as it is.", owner };
  }
  return {
    title: "This organisation is read-only",
    detail: `Everything is still here, but nothing new can be added or changed.${owner ? "" : " An owner can put this right on the Billing page."}`, owner
  };
}
