import { webAdminOrgPath } from "@shared/org-server/webAdmin";
import type { FlattenedOrg, OrgSettingsTab } from "@/components/app/types/organizations.types";

/** The web page showing the same thing as each settings tab. Servers are set up per desktop, so that tab has none. */
const WEB_ADMIN_PAGES: Readonly<Record<OrgSettingsTab, string>> = {
  library: "library",
  members: "members",
  insights: "usage",
  governance: "governance",
  activity: "activity",
  servers: "members"
};

/** Where to manage `selected` in a browser, or null when its server has no web admin. */
export function orgWebAdminUrl(selected: Pick<FlattenedOrg, "server" | "hasWebAdmin" | "org">, tab: OrgSettingsTab): string | null {
  return selected.hasWebAdmin ? `${selected.server}${webAdminOrgPath(selected.org.id, WEB_ADMIN_PAGES[tab])}` : null;
}
