import type { OrgActionInputOf, OrgActionKind } from "@shared/types/org-server/actions.types";
import type { OrganizationEvent, OrganizationView, OrganizationViewRequest, OrgRunOutcome } from "@shared/types/org-server/gateway.types";
import type { SharedThreadLink } from "@shared/types/org-server/threads.types";

export interface OrganizationBridge {
  request(input: OrganizationViewRequest): Promise<OrganizationView>;
  /** Runs one org action on a server the user has added. */
  run<K extends OrgActionKind>(server: string, action: OrgActionInputOf<K>): Promise<OrgRunOutcome<K>>;
  /** Called with the whole view whenever it changes; returns an unsubscribe function. */
  onChanged(listener: (view: OrganizationView) => void): () => void;
  /** Called with each live event from an org the user belongs to; returns an unsubscribe function. */
  onEvent(listener: (event: OrganizationEvent) => void): () => void;
  /** Reads persisted local-conversation <-> shared-thread links. */
  listThreadLinks(): Promise<SharedThreadLink[]>;
  saveThreadLink(link: SharedThreadLink): Promise<SharedThreadLink>;
  deleteThreadLink(conversationId: string): Promise<void>;
}
