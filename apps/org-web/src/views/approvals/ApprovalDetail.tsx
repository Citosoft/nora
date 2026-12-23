import { useCallback, useState } from "react";
import { canAnswerApproval } from "@shared/org-server/approvals";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { resolveMemberName } from "@shared/org-server/memberPresentation";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import { useToaster } from "@/context/toasts";
import { useLoad } from "@/hooks/useLoad";
import { useOrgAction } from "@/hooks/useOrgAction";
import { approvalSourceLabel, currentApprovalStatus } from "@/logic/approvalReview";
import type { ApprovalDetailProps } from "@/types/approvals.types";
import type { BackLink } from "@/types/ui.types";
import { ApprovalReview } from "./ApprovalReview";

const failureMessage = (error: unknown): string => orgServerFailure(error, "This approval could not be loaded.").message;

export function ApprovalDetail({ client, detail, approvalId, navigate }: ApprovalDetailProps) {
  const { org, you, members } = detail;
  const { notify } = useToaster();
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "get-approval", orgId: org.id, approvalId }, signal), [client, org.id, approvalId]);
  const { state, reload } = useLoad(load, failureMessage);
  const { busy, error, setError, perform } = useOrgAction();
  const [cancelling, setCancelling] = useState(false);
  const back: BackLink = { label: "Approvals", to: { kind: "org", orgId: org.id, page: "approvals" }, navigate };

  if (state.status === "loading") return <><PageHeader back={back} title="Approval" description="Loading…" /><Skeleton label="Loading approval" /></>;
  if (state.status === "failed") return <><PageHeader back={back} title="Approval" description="" /><LoadFailure message={state.message} onRetry={reload} /></>;
  const { approval } = state.value;
  const pending = currentApprovalStatus(approval, Date.now()) === "pending";

  const cancel = async (): Promise<void> => {
    if (!await perform(async (signal) => { await client.run({ kind: "cancel-approval", orgId: org.id, approvalId }, signal); })) return;
    setCancelling(false);
    notify("Request cancelled");
    reload();
  };

  return (
    <>
      <PageHeader back={back} title={approval.title} description={`${resolveMemberName(approval.requestedBy, members)} asked from ${approvalSourceLabel(approval)}.`}
        actions={pending && approval.requestedBy === you.userId && <button type="button" className="button danger-outline" onClick={() => setCancelling(true)}>Cancel request</button>} />
      <ApprovalReview client={client} orgId={org.id} approval={approval} members={members} canAnswer={pending && canAnswerApproval(you, approval.approver)} onAnswered={reload} />
      {cancelling && (
        <ConfirmDialog title="Cancel this request?" description="Approvers will no longer be able to answer it." confirmLabel="Cancel request" busy={busy} error={error}
          onConfirm={() => void cancel()} onClose={() => { setCancelling(false); setError(null); }} />
      )}
    </>
  );
}
