import type { ActivityFilter } from "@shared/types/org-server/activity.types";
import type { ApprovalListScope, CreateApprovalRequest, RespondApprovalRequest } from "@shared/types/org-server/approvals.types";
import type { PublishLibraryItemRequest } from "@shared/types/org-server/library.types";
import type { CreateInviteRequest, InvitePreview, OrgSummary } from "@shared/types/org-server/organizations.types";
import type { UpdateOrgPolicyRequest } from "@shared/types/org-server/policies.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type {
  AddSharedThreadParticipantsRequest,
  CreateSharedThreadRequestParsed,
  PostSharedThreadMessagesRequestParsed
} from "@shared/types/org-server/threads.types";
import type { IngestUsageRequest, UsageSummaryQuery } from "@shared/types/org-server/usage.types";
import type { Actor, MembershipIndexUpdate, OrgEffects, OrgResult } from "./core.types";

/** Publish input after the HTTP layer has canonicalised the definition (`body`) and hashed it. */
export type PublishInput = Omit<PublishLibraryItemRequest, "definition"> & { readonly body: string; readonly contentHash: string };

/**
 * Every operation on one org, as data. The org's Durable Object (or a self-host equivalent) receives these over a
 * single entry point and runs each in one transaction, so the HTTP layer never touches org storage directly.
 */
export type OrgOperation =
  | { readonly kind: "create"; readonly orgId: string; readonly name: string }
  | { readonly kind: "detail" }
  | { readonly kind: "rename"; readonly name: string }
  | { readonly kind: "delete" }
  /** Who to bill and for how many people. Refused unless the caller may manage billing. */
  | { readonly kind: "billed-org" }
  /** Records what billing just said, for the same people. */
  | { readonly kind: "save-standing"; readonly readOnlyFrom: string | null }
  | { readonly kind: "update-member"; readonly userId: string; readonly role: OrgRole }
  | { readonly kind: "remove-member"; readonly userId: string }
  | { readonly kind: "list-invites" }
  | { readonly kind: "create-invite"; readonly input: CreateInviteRequest; readonly codeHash: string }
  | { readonly kind: "revoke-invite"; readonly inviteId: string }
  | { readonly kind: "accept-invite"; readonly codeHash: string }
  | { readonly kind: "list-library" }
  | { readonly kind: "get-library-item"; readonly itemId: string }
  | { readonly kind: "get-library-version"; readonly itemId: string; readonly version: number }
  | { readonly kind: "publish"; readonly input: PublishInput }
  | { readonly kind: "record-install"; readonly itemId: string; readonly version: number }
  | { readonly kind: "remove-library-item"; readonly itemId: string }
  | { readonly kind: "create-approval"; readonly input: CreateApprovalRequest }
  | { readonly kind: "list-approvals"; readonly scope: ApprovalListScope }
  | { readonly kind: "get-approval"; readonly approvalId: string }
  | { readonly kind: "respond-approval"; readonly approvalId: string; readonly input: RespondApprovalRequest }
  | { readonly kind: "cancel-approval"; readonly approvalId: string }
  | { readonly kind: "get-policy" }
  | { readonly kind: "update-policy"; readonly input: UpdateOrgPolicyRequest }
  | { readonly kind: "list-activity"; readonly before: number | null; readonly limit: number; readonly filter?: ActivityFilter }
  | { readonly kind: "ingest-usage"; readonly input: IngestUsageRequest }
  | { readonly kind: "usage-summary"; readonly query: UsageSummaryQuery }
  | { readonly kind: "list-threads" }
  | { readonly kind: "create-thread"; readonly input: CreateSharedThreadRequestParsed }
  | { readonly kind: "get-thread"; readonly threadId: string; readonly afterSeq?: number }
  | { readonly kind: "post-thread-messages"; readonly threadId: string; readonly input: PostSharedThreadMessagesRequestParsed }
  | { readonly kind: "add-thread-participants"; readonly threadId: string; readonly input: AddSharedThreadParticipantsRequest }
  | { readonly kind: "remove-thread-participant"; readonly threadId: string; readonly userId: string }
  | { readonly kind: "mark-thread-read"; readonly threadId: string; readonly lastReadSeq: number }
  | { readonly kind: "delete-thread"; readonly threadId: string };

export interface OrgOperationOutcome {
  /** The value is validated against its response contract by the HTTP layer, which owns response shapes. */
  readonly result: OrgResult<unknown>;
  readonly effects: OrgEffects;
}

/** The narrow surface the HTTP layer needs from one org, whatever hosts it. */
export interface OrgHubPort {
  call(actor: Actor, operation: OrgOperation): Promise<OrgResult<unknown>>;
  memberRole(userId: string): Promise<OrgRole | null>;
  /** Unauthenticated: the join page's view of an invite, looked up by the hash of its code. */
  previewInvite(codeHash: string): Promise<InvitePreview>;
  /** Accepts a WebSocket upgrade for a member already checked by the caller. */
  connect(request: Request, userId: string): Promise<Response>;
}

export interface UserHubPort {
  list(): Promise<OrgSummary[]>;
  count(): Promise<number>;
  apply(updates: readonly MembershipIndexUpdate[]): Promise<void>;
}
