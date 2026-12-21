import type { EventSubscription } from "@main/types/execution/engine.types";
import type { ConversationHeader } from "@shared/types/conversation/queries.types";
import type { InboxOrgThreadSource } from "@shared/types/inbox/inbox.types";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";
import type { SharedThreadLink } from "@shared/types/org-server/threads.types";
import type { OrganizationService } from "./service.types";

export interface SharedThreadLinksState {
  readonly version: 1;
  readonly links: readonly SharedThreadLink[];
}

export interface SharedThreadLinksPort {
  list(): Promise<SharedThreadLink[]>;
  save(link: SharedThreadLink): Promise<SharedThreadLink>;
  remove(conversationId: string): Promise<void>;
}

/** Minimal execution-host surface needed to mirror completed turns of linked threads in the background. */
export interface SharedThreadMirrorHost {
  subscribe(subscription: EventSubscription): () => void;
  eventCursor(): number;
  header(conversationId: string): ConversationHeader | null;
}

export interface OrgThreadsCoordinatorOptions {
  organizations(): OrganizationService | null;
  linksStore: SharedThreadLinksPort;
  host?: SharedThreadMirrorHost;
  ownerName?(): string;
  onInboxChanged(): void;
}

export interface OrgThreadsCoordinator {
  inboxThreads(): InboxOrgThreadSource[];
  listLinks(): Promise<SharedThreadLink[]>;
  saveLink(link: SharedThreadLink): Promise<SharedThreadLink>;
  deleteLink(conversationId: string): Promise<void>;
  onOrganizationsChanged(view: OrganizationView): void;
  onOrganizationEvent(event: OrganizationEvent): void;
  refresh(): void;
  dispose(): void;
}
