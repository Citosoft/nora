import type { z } from "zod";
import { approvalIdSchema } from "@shared/org-server/approvals";
import { libraryItemIdSchema } from "@shared/org-server/library";
import { orgIdSchema } from "@shared/org-server/organizations";
import { WEB_ADMIN_JOIN_PATH, WEB_ADMIN_PATH, WEB_ADMIN_PLUS_PATH, webAdminOrgPath } from "@shared/org-server/webAdmin";
import { ORG_PAGES } from "./orgPages";
import type { AdminRoute, OrgPageId, SignInPurpose } from "@/types/route.types";

/** Pages that open one item at `/<page>/<id>`. */
const ITEM_IDS: Readonly<Partial<Record<OrgPageId, z.ZodType<string>>>> = { approvals: approvalIdSchema, library: libraryItemIdSchema };

/**
 * `/admin` opens the last organisation used, `/admin/join` accepts an invite, `/admin/plus` is the person's own Nora Plus, and `/admin/orgs/<id>/<page>` is a page
 * of one organisation. Anything else goes home.
 */
export function parseRoute(pathname: string): AdminRoute {
  const [section, rawOrgId, rawPage, rawItemId] = pathname.slice(WEB_ADMIN_PATH.length).split("/").filter(Boolean);
  if (section === "join") return { kind: "join" };
  if (section === "plus") return { kind: "plus" };
  const orgId = orgIdSchema.safeParse(rawOrgId);
  if (section !== "orgs" || !orgId.success) return { kind: "home" };
  const page = ORG_PAGES.find((id) => id === rawPage) ?? "members";
  const itemId = ITEM_IDS[page]?.safeParse(rawItemId);
  return { kind: "org", orgId: orgId.data, page, ...(itemId?.success ? { itemId: itemId.data } : {}) };
}

export function routePath(route: AdminRoute): string {
  switch (route.kind) {
    case "home": return WEB_ADMIN_PATH;
    case "join": return WEB_ADMIN_JOIN_PATH;
    case "plus": return WEB_ADMIN_PLUS_PATH;
    case "org": return webAdminOrgPath(route.orgId, route.page, route.itemId);
  }
}

export function signInPurpose(route: AdminRoute): SignInPurpose {
  return route.kind === "join" || route.kind === "plus" ? route.kind : "admin";
}
