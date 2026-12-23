import type { ReactNode } from "react";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { InviteLink } from "@shared/types/org-server/organizations.types";

/** The invite being accepted. It is for this page's own server, so that part of the link is dropped. */
export type PendingInvite = Pick<InviteLink, "orgId" | "code">;

export interface JoinScreenProps {
  readonly client: OrgServerClient;
  readonly accountMenu: ReactNode;
  readonly onJoined: (orgId: string) => void;
  readonly onDismiss: () => void;
}

export interface InviteOfferProps extends Omit<JoinScreenProps, "accountMenu"> {
  readonly invite: PendingInvite;
}
