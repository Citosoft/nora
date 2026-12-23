import type { OrgPermission } from "@shared/types/org-server/roles.types";
import type { OrgPageId } from "@/types/route.types";

/** Null when every member may open the page. The server enforces the same permissions. */
const PAGE_PERMISSIONS: Readonly<Record<OrgPageId, OrgPermission | null>> = {
  members: null,
  invites: "invites.manage",
  approvals: null,
  library: null,
  usage: null,
  activity: null,
  governance: null,
  billing: "org.manage",
  settings: "org.manage"
};

export const ORG_PAGES: readonly OrgPageId[] = ["members", "invites", "approvals", "library", "usage", "activity", "governance", "billing", "settings"];

export const PAGE_LABELS: Readonly<Record<OrgPageId, string>> = {
  members: "Members",
  invites: "Invites",
  approvals: "Approvals",
  library: "Library",
  usage: "Usage",
  activity: "Activity",
  governance: "Governance",
  billing: "Billing",
  settings: "Settings"
};

/** `billing` is whether this server charges at all. */
export function pagesFor(permits: (permission: OrgPermission) => boolean, billing: boolean): readonly OrgPageId[] {
  return ORG_PAGES.filter((page) => {
    const needed = PAGE_PERMISSIONS[page];
    return (page !== "billing" || billing) && (needed === null || permits(needed));
  });
}
