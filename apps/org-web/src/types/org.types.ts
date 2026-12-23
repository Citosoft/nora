import type { ReactNode } from "react";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { OrgDetail, OrgMember, OrgSummary } from "@shared/types/org-server/organizations.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { Navigate, OrgPageId } from "./route.types";

/** What every page of an organisation works with. */
export interface OrgPageProps {
  readonly client: OrgServerClient;
  readonly detail: OrgDetail;
  /** Reloads the organisation after a change. */
  readonly onChanged: () => void;
  /** The organisation is no longer available to this user. */
  readonly onLeft: () => void;
  /** The approval or library item open on this page, or null for the page itself. */
  readonly itemId: string | null;
  readonly navigate: Navigate;
}

export interface ConsoleProps {
  readonly client: OrgServerClient;
  readonly serverName: string;
  /** Whether this server charges, and so has a billing page. */
  readonly billing: boolean;
  readonly accountMenu: ReactNode;
}

export interface SidebarProps {
  readonly orgs: readonly OrgSummary[];
  readonly current: OrgSummary;
  readonly pages: readonly OrgPageId[];
  readonly page: OrgPageId;
  readonly serverName: string;
  readonly accountMenu: ReactNode;
  readonly navigate: Navigate;
  readonly onCreateOrg: () => void;
}

export interface OrgSwitcherProps extends Pick<SidebarProps, "orgs" | "current" | "serverName" | "navigate" | "onCreateOrg"> {}

export interface OrgViewProps {
  readonly client: OrgServerClient;
  readonly orgId: string;
  readonly page: OrgPageId;
  readonly itemId: string | null;
  readonly navigate: Navigate;
  readonly onChanged: () => void;
  readonly onLeft: () => void;
}

export interface CreateOrgDialogProps {
  readonly client: OrgServerClient;
  readonly onCreated: (orgId: string) => void;
  readonly onClose: () => void;
}

export interface CreateOrgFormProps extends Omit<CreateOrgDialogProps, "onClose"> {
  readonly onCancel?: () => void;
}

export interface InviteDialogProps {
  readonly client: OrgServerClient;
  readonly orgId: string;
  readonly onCreated: () => void;
  readonly onClose: () => void;
}

/** A member change waiting for the user to confirm it. */
export type PendingMemberChange =
  | { readonly kind: "remove"; readonly member: OrgMember }
  | { readonly kind: "own-role"; readonly role: OrgRole };

