import { ORG_LIMITS } from "@shared/org-server/constants";
import { activeOrgFromView } from "./activeOrg";
import type { ActiveOrgRef } from "@main/types/org-server/activeOrg.types";
import type { InboxOrgApprovalSource } from "@shared/types/inbox/inbox.types";
import type { Approval } from "@shared/types/org-server/approvals.types";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";
import type {
  LoopApprovalHandle,
  LoopApprovalRequestInput,
  OrgApprovalsCoordinator,
  OrgApprovalsCoordinatorOptions
} from "@main/types/org-server/approvals.types";

const DEFAULT_POLL_INTERVAL_MS = 30_000;
const DEFAULT_EXPIRY_HOURS = 72;


interface ApprovalWaiter {
  resolve(approval: Approval): void;
  reject(error: Error): void;
  pollNow(): void;
  cleanup(): void;
}


const approvalKey = (server: string, orgId: string, approvalId: string): string => `${server}\n${orgId}\n${approvalId}`;

/**
 * Coordinates organisation approvals for both sides of a team:
 * - Workflow runs request an approval from the active organisation and wait on live WebSocket updates (with poll fallback).
 * - Incoming `for-me` approvals from the active organisation feed the desktop Inbox (and through it, desktop + phone notifications).
 */
export function createOrgApprovalsCoordinator(options: OrgApprovalsCoordinatorOptions): OrgApprovalsCoordinator {
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const waiters = new Map<string, Set<ApprovalWaiter>>();
  let currentOrg: ActiveOrgRef | null = null;
  let inboxItems: InboxOrgApprovalSource[] = [];
  let inboxSignature = "";
  let refreshGeneration = 0;
  let disposed = false;

  const setInboxItems = (next: InboxOrgApprovalSource[]): void => {
    const signature = JSON.stringify(next);
    if (signature === inboxSignature) return;
    inboxSignature = signature;
    inboxItems = next;
    options.onInboxChanged();
  };

  const settleWaiters = (server: string, orgId: string, approval: Approval): void => {
    if (approval.status === "pending") return;
    const key = approvalKey(server, orgId, approval.id);
    const group = waiters.get(key);
    if (!group) return;
    waiters.delete(key);
    for (const waiter of group) {
      waiter.cleanup();
      waiter.resolve(approval);
    }
  };

  const refreshInbox = (): void => {
    if (disposed) return;
    const service = options.organizations();
    const target = currentOrg ?? activeOrgFromView(service?.view() ?? null);
    currentOrg = target;
    const generation = ++refreshGeneration;
    if (!service || !target) {
      setInboxItems([]);
      return;
    }
    void Promise.all([
      service.run(target.server, { kind: "list-approvals", orgId: target.orgId, scope: "for-me" }),
      service.run(target.server, { kind: "org-detail", orgId: target.orgId })
    ]).then(([approvalsOutcome, detailOutcome]) => {
      if (disposed || generation !== refreshGeneration) return;
      if (!approvalsOutcome.ok) return;
      const memberNames = new Map<string, string>();
      if (detailOutcome.ok && "members" in detailOutcome.value) {
        for (const member of detailOutcome.value.members) {
          const label = member.name?.trim() || member.email?.trim() || member.userId;
          memberNames.set(member.userId, label);
        }
      }
      const list = "approvals" in approvalsOutcome.value ? approvalsOutcome.value.approvals : [];
      const next: InboxOrgApprovalSource[] = list
        .filter((entry) => entry.status === "pending")
        .map((entry) => ({
          server: target.server,
          orgId: target.orgId,
          orgName: target.orgName,
          approvalId: entry.id,
          title: entry.title,
          message: entry.message,
          workflowName: entry.source.kind === "workflow"
            ? entry.source.workflowName
            : `${entry.source.connectorName} · ${entry.source.toolName}`,
          requestedBy: memberNames.get(entry.requestedBy) ?? entry.requestedBy,
          approver: entry.approver,
          attachments: entry.attachments,
          createdAt: entry.createdAt,
          expiresAt: entry.expiresAt
        }));
      setInboxItems(next);
    }).catch(() => undefined);
  };

  return {
    inboxApprovals: () => inboxItems,
    onOrganizationsChanged(view: OrganizationView) {
      currentOrg = activeOrgFromView(view);
      refreshInbox();
      if (view.signedIn) {
        for (const group of waiters.values()) {
          for (const waiter of group) waiter.pollNow();
        }
      }
    },
    onOrganizationEvent(event: OrganizationEvent) {
      if (event.event.type === "approval") {
        settleWaiters(event.server, event.orgId, event.event.approval);
        if (currentOrg && currentOrg.server === event.server && currentOrg.orgId === event.orgId) {
          refreshInbox();
        }
      } else if (event.event.type === "org-changed") {
        if (currentOrg && currentOrg.server === event.server && currentOrg.orgId === event.orgId) {
          refreshInbox();
        }
      }
    },
    refresh: refreshInbox,
    async requestApproval(input: LoopApprovalRequestInput): Promise<LoopApprovalHandle> {
      const service = options.organizations();
      const target = activeOrgFromView(service?.view() ?? null);
      if (!service || !target) {
        throw new Error("Join or create an organisation in Settings → Organisations before running an approval stage.");
      }
      const expiresInHours = Math.min(
        ORG_LIMITS.approvalMaxLifetimeHours,
        Math.max(1, Math.round(input.expiresInHours ?? DEFAULT_EXPIRY_HOURS))
      );
      const outcome = await service.run(target.server, {
        kind: "create-approval",
        orgId: target.orgId,
        input: {
          title: input.title.trim().slice(0, ORG_LIMITS.approvalTitleMaxLength) || "Workflow approval",
          message: input.message.trim().slice(0, ORG_LIMITS.approvalMessageMaxLength),
          approver: input.approver,
          source: input.source,
          ...(input.attachments && input.attachments.length > 0 ? { attachments: [...input.attachments] } : {}),
          expiresInHours
        }
      });
      if (!outcome.ok) throw new Error(outcome.message);
      if (!("approval" in outcome.value)) throw new Error("Organisation server returned an unexpected approval response.");
      return { server: target.server, orgId: target.orgId, orgName: target.orgName, approval: outcome.value.approval };
    },
    waitForApproval(server: string, orgId: string, approvalId: string, signal: AbortSignal): Promise<Approval> {
      if (signal.aborted) return Promise.reject(new Error("Approval wait was cancelled."));
      const key = approvalKey(server, orgId, approvalId);
      return new Promise<Approval>((resolve, reject) => {
        let timer: ReturnType<typeof setInterval> | null = null;
        const onAbort = (): void => {
          waiter.cleanup();
          reject(new Error("Approval wait was cancelled."));
        };
        const poll = async (): Promise<void> => {
          const service = options.organizations();
          if (!service || signal.aborted || disposed) return;
          const outcome = await service.run(server, { kind: "get-approval", orgId, approvalId });
          if (!outcome.ok || !("approval" in outcome.value)) return;
          if (outcome.value.approval.status !== "pending") {
            settleWaiters(server, orgId, outcome.value.approval);
          }
        };
        const waiter: ApprovalWaiter = {
          resolve,
          reject,
          pollNow: () => { void poll(); },
          cleanup() {
            if (timer !== null) { clearInterval(timer); timer = null; }
            signal.removeEventListener("abort", onAbort);
            const group = waiters.get(key);
            if (group) {
              group.delete(waiter);
              if (group.size === 0) waiters.delete(key);
            }
          }
        };
        const group = waiters.get(key) ?? new Set<ApprovalWaiter>();
        group.add(waiter);
        waiters.set(key, group);
        signal.addEventListener("abort", onAbort, { once: true });

        void poll();
        timer = setInterval(() => { void poll(); }, pollIntervalMs);
        timer.unref?.();
      });
    },
    async cancelApproval(server: string, orgId: string, approvalId: string): Promise<void> {
      const service = options.organizations();
      if (!service) return;
      await service.run(server, { kind: "cancel-approval", orgId, approvalId }).catch(() => undefined);
    },
    dispose() {
      disposed = true;
      for (const group of waiters.values()) {
        for (const waiter of group) {
          waiter.cleanup();
          waiter.reject(new Error("Nora is shutting down."));
        }
      }
      waiters.clear();
    }
  };
}
