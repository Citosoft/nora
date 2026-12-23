import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { roleLabel } from "@shared/org-server/memberPresentation";
import { Initials } from "@/components/Initials";
import type { OrgSwitcherProps } from "@/types/org.types";

export function OrgSwitcher({ orgs, current, serverName, navigate, onCreateOrg }: OrgSwitcherProps) {
  return (
    <Menu.Root>
      <Menu.Trigger className="org-switcher" aria-label={`Organisation: ${current.name}. Switch organisation`}>
        <Initials name={current.name} shape="org" />
        <span className="two-lines"><strong>{current.name}</strong><small>{serverName}</small></span>
        <ChevronsUpDown size={14} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="popup org-menu" align="start" sideOffset={4} collisionPadding={8}>
          {orgs.map((org) => (
            <Menu.Item key={org.id} className="popup-item" onSelect={() => navigate({ kind: "org", orgId: org.id, page: "members" })}>
              <Initials name={org.name} shape="org" />
              <span>{org.name}<small>{roleLabel(org.role)}</small></span>
              {org.id === current.id && <Check size={14} aria-label="Open now" className="trailing" />}
            </Menu.Item>
          ))}
          <Menu.Separator className="popup-separator" />
          <Menu.Item className="popup-item" onSelect={onCreateOrg}><Plus size={16} aria-hidden="true" />Create organisation</Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
