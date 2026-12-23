import { UserPlus } from "lucide-react";
import { useCallback, useState } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { memberDisplayName, roleLabel } from "@shared/org-server/memberPresentation";
import { orgRoleRank } from "@shared/org-server/roles";
import type { Invite } from "@shared/types/org-server/organizations.types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { RowMenu } from "@/components/RowMenu";
import { Skeleton } from "@/components/Skeleton";
import { useToaster } from "@/context/toasts";
import { useLoad } from "@/hooks/useLoad";
import { useOrgAction } from "@/hooks/useOrgAction";
import { formatDate } from "@/logic/dates";
import { isReadOnly } from "@/logic/restriction";
import { inviteAudience, isInviteOpen } from "@/logic/invites";
import type { OrgPageProps } from "@/types/org.types";
import type { TableColumn } from "@/types/table.types";
import { InviteDialog } from "./InviteDialog";

const failureMessage = (error: unknown): string => orgServerFailure(error, "Invites could not be loaded.").message;

export function InvitesPage({ client, detail }: OrgPageProps) {
  const orgId = detail.org.id;
  const { notify } = useToaster();
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "list-invites", orgId }, signal), [client, orgId]);
  const { state, reload } = useLoad(load, failureMessage);
  const { busy, error, setError, perform } = useOrgAction();
  const [inviting, setInviting] = useState(false);
  const [revoking, setRevoking] = useState<Invite | null>(null);

  const revoke = async (invite: Invite): Promise<void> => {
    if (!await perform(async (signal) => { await client.run({ kind: "revoke-invite", orgId, inviteId: invite.id }, signal); })) return;
    setRevoking(null);
    notify("Invite revoked");
    reload();
  };
  const creatorName = (invite: Invite): string => {
    const creator = detail.members.find((member) => member.userId === invite.createdBy);
    return creator ? memberDisplayName(creator) : "Former member";
  };
  const columns: readonly TableColumn<Invite>[] = [
    { id: "for", header: "For", sortValue: inviteAudience, render: (invite) => <strong>{inviteAudience(invite)}</strong> },
    { id: "role", header: "Role", sortValue: (invite) => orgRoleRank(invite.role), render: (invite) => roleLabel(invite.role) },
    { id: "used", header: "Joined", sortValue: (invite) => invite.uses, render: (invite) => `${invite.uses} of ${invite.maxUses}` },
    { id: "creator", header: "Created by", sortValue: creatorName, render: creatorName },
    { id: "expires", header: "Expires", sortValue: (invite) => Date.parse(invite.expiresAt), render: (invite) => formatDate(invite.expiresAt) }
  ];
  const inviteButton = <button type="button" className="button primary" disabled={isReadOnly(detail)} onClick={() => setInviting(true)}><UserPlus size={16} aria-hidden="true" />Invite people</button>;

  return (
    <>
      <PageHeader title="Invites" description="Links people can still use to join. Used, expired and revoked links are not listed." actions={inviteButton} />
      {state.status === "loading" && <Skeleton label="Loading invites" />}
      {state.status === "failed" && <LoadFailure message={state.message} onRetry={reload} />}
      {state.status === "ready" && (
        <DataTable label="Open invites" rows={state.value.invites.filter((invite) => isInviteOpen(invite, Date.now()))} rowKey={(invite) => invite.id}
          columns={columns} defaultSort={{ columnId: "expires", direction: "ascending" }}
          empty={<EmptyState title="No open invites" description="Invite someone to give them access to this organisation." />}
          actions={(invite) => <RowMenu label={`Actions for the invite for ${inviteAudience(invite)}`} disabled={busy} items={[{ label: "Revoke invite", danger: true, onSelect: () => setRevoking(invite) }]} />} />
      )}
      {inviting && <InviteDialog client={client} orgId={orgId} onCreated={reload} onClose={() => setInviting(false)} />}
      {revoking && (
        <ConfirmDialog title="Revoke this invite?" confirmLabel="Revoke invite" busy={busy} error={error}
          description={`The link stops working straight away. People who already joined keep their access.`}
          onConfirm={() => void revoke(revoking)} onClose={() => { setRevoking(null); setError(null); }} />
      )}
    </>
  );
}
