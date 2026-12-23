import { useCallback } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { resolveMemberName } from "@shared/org-server/memberPresentation";
import { approverLabel } from "@shared/org-server/policyPresentation";
import type { Approval } from "@shared/types/org-server/approvals.types";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { LoadFailure } from "@/components/LoadFailure";
import { RouteLink } from "@/components/RouteLink";
import { Skeleton } from "@/components/Skeleton";
import { useLoad } from "@/hooks/useLoad";
import { useRefreshOnReturn } from "@/hooks/useRefreshOnReturn";
import { APPROVAL_STATUS_LABELS, approvalSourceLabel, currentApprovalStatus } from "@/logic/approvalReview";
import { formatDateTime } from "@/logic/dates";
import type { ApprovalListProps } from "@/types/approvals.types";
import type { TableColumn } from "@/types/table.types";
import { ApprovalStatusBadge } from "./ApprovalStatusBadge";

const failureMessage = (error: unknown): string => orgServerFailure(error, "Approvals could not be loaded.").message;

export function ApprovalList({ client, detail, scope, navigate }: ApprovalListProps) {
  const orgId = detail.org.id;
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "list-approvals", orgId, scope }, signal), [client, orgId, scope]);
  const { state, reload } = useLoad(load, failureMessage);
  useRefreshOnReturn(reload);
  if (state.status === "loading") return <Skeleton label="Loading approvals" />;
  if (state.status === "failed") return <LoadFailure message={state.message} onRetry={reload} />;

  const statusOf = (approval: Approval) => currentApprovalStatus(approval, Date.now());
  const requester = (approval: Approval): string => resolveMemberName(approval.requestedBy, detail.members);
  const approver = (approval: Approval): string => approverLabel(approval.approver, detail.members);
  const request: TableColumn<Approval> = {
    id: "request", header: "Request", sortValue: (approval) => approval.title,
    render: (approval) => (
      <RouteLink to={{ kind: "org", orgId, page: "approvals", itemId: approval.id }} navigate={navigate} className="two-lines row-link">
        <strong>{approval.title}</strong><small>{approvalSourceLabel(approval)}</small>
      </RouteLink>
    )
  };
  const sent: TableColumn<Approval> = { id: "sent", header: "Sent", sortValue: (approval) => Date.parse(approval.createdAt), render: (approval) => formatDateTime(approval.createdAt) };
  const columns: readonly TableColumn<Approval>[] = scope === "for-me"
    ? [request, { id: "requester", header: "Requested by", sortValue: requester, render: requester }, sent,
      { id: "expires", header: "Expires", sortValue: (approval) => Date.parse(approval.expiresAt), render: (approval) => formatDateTime(approval.expiresAt) }]
    : [request, { id: "approver", header: "Approver", sortValue: approver, render: approver },
      { id: "status", header: "Status", sortValue: (approval) => APPROVAL_STATUS_LABELS[statusOf(approval)], render: (approval) => <ApprovalStatusBadge status={statusOf(approval)} /> }, sent];

  return (
    <DataTable label="Approvals" rows={state.value.approvals} rowKey={(approval) => approval.id} columns={columns}
      searchText={(approval) => `${approval.title} ${approvalSourceLabel(approval)} ${requester(approval)} ${approver(approval)}`}
      defaultSort={scope === "for-me" ? { columnId: "expires", direction: "ascending" } : { columnId: "sent", direction: "descending" }}
      empty={scope === "for-me"
        ? <EmptyState title="Nothing is waiting for you" description="When a workflow or a governance rule needs your decision, it appears here." />
        : <EmptyState title="You haven’t requested any approvals" description="Requests your workflows and connected apps make from the Nora app are listed here with their answers." />} />
  );
}
