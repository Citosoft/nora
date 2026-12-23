import { ChartNoAxesColumn, CircleCheck, CreditCard, History, LibraryBig, Mail, Settings, Shield, Users, type LucideIcon } from "lucide-react";
import { RouteLink } from "@/components/RouteLink";
import { PAGE_LABELS } from "@/logic/orgPages";
import type { SidebarProps } from "@/types/org.types";
import type { OrgPageId } from "@/types/route.types";
import { OrgSwitcher } from "./OrgSwitcher";

const PAGE_ICONS: Readonly<Record<OrgPageId, LucideIcon>> = { members: Users, invites: Mail, approvals: CircleCheck, library: LibraryBig, usage: ChartNoAxesColumn, activity: History, governance: Shield, billing: CreditCard, settings: Settings };

export function Sidebar({ orgs, current, pages, page, serverName, accountMenu, navigate, onCreateOrg }: SidebarProps) {
  return (
    <aside className="sidebar">
      <OrgSwitcher orgs={orgs} current={current} serverName={serverName} navigate={navigate} onCreateOrg={onCreateOrg} />
      <nav aria-label="Organisation">
        {pages.map((id) => {
          const Icon = PAGE_ICONS[id];
          return (
            <RouteLink key={id} to={{ kind: "org", orgId: current.id, page: id }} navigate={navigate} current={id === page}>
              <Icon size={16} aria-hidden="true" />{PAGE_LABELS[id]}
            </RouteLink>
          );
        })}
      </nav>
      <div className="sidebar-account">{accountMenu}</div>
    </aside>
  );
}
