import type { ConversationInvocation } from "@main/types/execution/gateway.types";
import type { OrganizationReply } from "@shared/types/org-server/gateway.types";
import type { OrganizationService } from "./service.types";
import type { OrgThreadsCoordinator } from "./threads.types";

export interface OrganizationIpcDeps {
  ipc: {
    handle(channel: string, handler: (event: ConversationInvocation, input: unknown) => Promise<OrganizationReply>): void;
    removeHandler(channel: string): void;
  };
  service: OrganizationService;
  threads?: OrgThreadsCoordinator;
  isAllowedSender(event: ConversationInvocation): boolean;
}
