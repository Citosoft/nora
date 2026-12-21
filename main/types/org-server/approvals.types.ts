import type { InboxOrgApprovalSource } from "@shared/types/inbox/inbox.types";
import type { Approval, ApprovalAttachment, Approver, ApprovalSource } from "@shared/types/org-server/approvals.types";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrganizationService } from "./service.types";

export interface LoopApprovalRequestInput {
  readonly title: string;
  readonly message: string;
  readonly approver: Approver;
  readonly source: ApprovalSource;
  readonly attachments?: readonly ApprovalAttachment[];
  readonly expiresInHours?: number;
}

export interface LoopApprovalHandle {
  readonly server: string;
  readonly orgId: string;
  readonly orgName: string;
  readonly approval: Approval;
}

/** Narrow port `loopRunner` uses to pause on an organisation approval stage. */
export interface LoopOrgApprovalsPort {
  requestApproval(input: LoopApprovalRequestInput): Promise<LoopApprovalHandle>;
  waitForApproval(server: string, orgId: string, approvalId: string, signal: AbortSignal): Promise<Approval>;
  cancelApproval(server: string, orgId: string, approvalId: string): Promise<void>;
}

export interface OrgApprovalsCoordinatorOptions {
  organizations: () => Pick<OrganizationService, "view" | "run"> | null;
  onInboxChanged: () => void;
  /** Fallback poll interval while a workflow is waiting on an approval. */
  pollIntervalMs?: number;
}

export interface OrgApprovalsCoordinator extends LoopOrgApprovalsPort {
  /** Current pending approvals waiting on the user in their active organisation, for the Inbox. */
  inboxApprovals(): InboxOrgApprovalSource[];
  /** Call when `organizations` emits a view update. */
  onOrganizationsChanged(view: OrganizationView): void;
  /** Call when `organizations` emits a live server event. */
  onOrganizationEvent(event: OrganizationEvent): void;
  /** Refreshes pending inbox approvals immediately (e.g. after responding). */
  refresh(): void;
  dispose(): void;
}
