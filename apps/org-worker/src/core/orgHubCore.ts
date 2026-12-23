import { listActivity, latestActivitySeq } from "./activity";
import { cancelApproval, createApproval, expireDueApprovals, getApproval, listApprovals, nextApprovalExpiry, respondToApproval } from "./approvals";
import { billedOrg, requireBilledOrg } from "./billing";
import { createEffects, type OrgContext } from "./context";
import { directoryEntry, directoryReportedAt, setDirectoryReportedAt } from "./directory";
import { libraryItem, libraryVersionBody, listLibrary, publishLibraryItem, recordInstall, removeLibraryItem } from "./library";
import {
  acceptInvite,
  createInvite,
  createOrg,
  deleteOrg,
  listInvites,
  memberRole,
  orgDetail,
  previewInvite,
  removeMember,
  renameOrg,
  requireMember,
  revokeInvite,
  updateMemberRole
} from "./members";
import { OrgFailure } from "./orgFailure";
import { getOrgPolicy, updateOrgPolicy } from "./policies";
import { migrate } from "./schema";
import { isReadOnly, loadStanding, readOnlyFailure, restrictionFor, saveStanding, stoppedWhenReadOnly } from "./standing";
import {
  addSharedThreadParticipants,
  createSharedThread,
  deleteSharedThread,
  getSharedThread,
  listSharedThreads,
  markSharedThreadRead,
  postSharedThreadMessages,
  removeSharedThreadParticipant
} from "./threads";
import { ingestUsage } from "./usage/ingest";
import { usageSummary } from "./usage/summary";
import type { InvitePreview, OrgDetail } from "@shared/types/org-server/organizations.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { BilledOrg, OrgStanding } from "../types/billing.types";
import type { Actor, Clock, IdSource, OrgEffects, SqlDatabase } from "../types/core.types";
import type { DirectoryEntry } from "../types/directory.types";
import type { OrgOperation, OrgOperationOutcome } from "../types/operations.types";

export interface OrgHubCoreDeps {
  readonly db: SqlDatabase;
  readonly clock: Clock;
  readonly ids: IdSource;
  /** Whether this server charges. Without it nothing stored about billing has any effect. */
  readonly charges?: boolean;
  /** Reports unexpected errors without exposing them to callers. */
  readonly onInternalError?: (error: unknown) => void;
}

/** Host-agnostic org engine: migrates on creation, runs each operation in one transaction, returns its effects. */
export function createOrgHubCore(deps: OrgHubCoreDeps) {
  migrate(deps.db);

  function run<T>(work: (context: OrgContext) => T): { value: T; effects: OrgEffects } {
    const effects = createEffects();
    const value = deps.db.transaction(() => work({ db: deps.db, clock: deps.clock, ids: deps.ids, effects }));
    return { value, effects };
  }

  const now = (): number => deps.clock.now().getTime();
  const readOnly = (): boolean => deps.charges === true && isReadOnly(loadStanding(deps.db), now());

  function withRestriction(detail: OrgDetail): OrgDetail {
    const restriction = deps.charges === true ? restrictionFor(detail.you.role, loadStanding(deps.db), now()) : null;
    return restriction === null ? detail : { ...detail, restriction };
  }

  return {
    execute(actor: Actor, operation: OrgOperation): OrgOperationOutcome {
      try {
        const { value, effects } = run((context) => {
          const done = operation.kind === "detail" ? withRestriction(orgDetail(context, actor)) : executeOperation(context, actor, operation);
          // Thrown last, so it undoes the change but never hides a reason that would have refused it anyway.
          if (stoppedWhenReadOnly(operation) && readOnly()) throw readOnlyFailure();
          return done;
        });
        return {
          result: {
            ok: true,
            value,
            indexUpdates: effects.indexUpdates,
            ...(effects.webhookDispatches.length > 0 ? { webhookDispatches: effects.webhookDispatches } : {})
          },
          effects
        };
      } catch (error) {
        if (error instanceof OrgFailure && error.code !== "internal") {
          return { result: { ok: false, code: error.code, message: error.message }, effects: createEffects() };
        }
        deps.onInternalError?.(error);
        return { result: { ok: false, code: "internal", message: "Unexpected server error." }, effects: createEffects() };
      }
    },
    memberRole(userId: string): OrgRole | null {
      return run((context) => memberRole(context, userId)).value;
    },
    previewInvite(codeHash: string): InvitePreview {
      return run((context) => previewInvite(context, codeHash)).value;
    },
    directoryEntry(): DirectoryEntry | null {
      return run((context) => directoryEntry(context)).value;
    },
    directoryReportedAt(): number {
      return directoryReportedAt(deps.db);
    },
    setDirectoryReportedAt(at: number): void {
      setDirectoryReportedAt(deps.db, at);
    },
    billedOrg(): BilledOrg | null {
      return run((context) => billedOrg(context)).value;
    },
    standing(): OrgStanding {
      return loadStanding(deps.db);
    },
    saveStanding(standing: OrgStanding): void {
      saveStanding(deps.db, standing);
    },
    latestSeq(): number {
      return run((context) => latestActivitySeq(context)).value;
    },
    expireDue(): OrgEffects {
      return run((context) => expireDueApprovals(context)).effects;
    },
    nextExpiry(): Date | null {
      return run((context) => nextApprovalExpiry(context)).value;
    }
  };
}

export type OrgHubCore = ReturnType<typeof createOrgHubCore>;

function executeOperation(context: OrgContext, actor: Actor, operation: Exclude<OrgOperation, { kind: "detail" }>): unknown {
  switch (operation.kind) {
    case "create": return createOrg(context, actor, operation.orgId, operation.name);
    case "rename": return renameOrg(context, actor, operation.name);
    case "delete": return deleteOrg(context, actor);
    case "billed-org": return requireBilledOrg(context, actor);
    case "save-standing": {
      const { people } = requireBilledOrg(context, actor);
      return saveStanding(context.db, { people, checkedAt: context.clock.now().getTime(), readOnlyFrom: operation.readOnlyFrom === null ? null : Date.parse(operation.readOnlyFrom) });
    }
    case "update-member": return updateMemberRole(context, actor, operation.userId, operation.role);
    case "remove-member": return removeMember(context, actor, operation.userId);
    case "list-invites": return listInvites(context, actor);
    case "create-invite": return createInvite(context, actor, operation.input, operation.codeHash);
    case "revoke-invite": return revokeInvite(context, actor, operation.inviteId);
    case "accept-invite": return acceptInvite(context, actor, operation.codeHash);
    case "list-library": return listLibrary(context, actor);
    case "get-library-item": return libraryItem(context, actor, operation.itemId);
    case "get-library-version": return libraryVersionBody(context, actor, operation.itemId, operation.version);
    case "publish": return publishLibraryItem(context, actor, operation.input);
    case "record-install": return recordInstall(context, actor, operation.itemId, operation.version);
    case "remove-library-item": return removeLibraryItem(context, actor, operation.itemId);
    case "create-approval": return createApproval(context, actor, operation.input);
    case "list-approvals": return listApprovals(context, actor, operation.scope);
    case "get-approval": return getApproval(context, actor, operation.approvalId);
    case "respond-approval": return respondToApproval(context, actor, operation.approvalId, operation.input);
    case "cancel-approval": return cancelApproval(context, actor, operation.approvalId);
    case "get-policy": return getOrgPolicy(context, actor);
    case "update-policy": return updateOrgPolicy(context, actor, operation.input);
    case "ingest-usage": return ingestUsage(context, actor, operation.input);
    case "usage-summary": return usageSummary(context, actor, operation.query);
    case "list-activity":
      requireMember(context, actor);
      return listActivity(context, operation.before, operation.limit, operation.filter);
    case "list-threads": return listSharedThreads(context, actor);
    case "create-thread": return createSharedThread(context, actor, operation.input);
    case "get-thread": return getSharedThread(context, actor, operation.threadId, operation.afterSeq);
    case "post-thread-messages": return postSharedThreadMessages(context, actor, operation.threadId, operation.input);
    case "add-thread-participants": return addSharedThreadParticipants(context, actor, operation.threadId, operation.input);
    case "remove-thread-participant": return removeSharedThreadParticipant(context, actor, operation.threadId, operation.userId);
    case "mark-thread-read": return markSharedThreadRead(context, actor, operation.threadId, operation.lastReadSeq);
    case "delete-thread": return deleteSharedThread(context, actor, operation.threadId);
  }
}
