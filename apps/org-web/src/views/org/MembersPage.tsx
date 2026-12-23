import { UserPlus } from "lucide-react";
import { useState } from "react";
import { memberDisplayName, ORG_ROLE_META, roleLabel } from "@shared/org-server/memberPresentation";
import { canChangeMemberRole, orgRoleRank, roleAllows } from "@shared/org-server/roles";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { Initials } from "@/components/Initials";
import { PageHeader } from "@/components/PageHeader";
import { RowMenu } from "@/components/RowMenu";
import { SelectField } from "@/components/SelectField";
import { useToaster } from "@/context/toasts";
import { useOrgAction } from "@/hooks/useOrgAction";
import { formatDate } from "@/logic/dates";
import { isReadOnly } from "@/logic/restriction";
import type { OrgPageProps, PendingMemberChange } from "@/types/org.types";
import type { SelectOption } from "@/types/ui.types";
import type { TableColumn } from "@/types/table.types";
import { InviteDialog } from "./InviteDialog";

const ROLE_FILTERS: readonly SelectOption<OrgRole | "all">[] = [{ value: "all", label: "All roles" }, ...ORG_ROLE_META.map(({ value, label }) => ({ value, label }))];

export function MembersPage({ client, detail, onChanged, onLeft }: OrgPageProps) {
  const { org, you, members } = detail;
  const { notify } = useToaster();
  const { busy, error, setError, perform } = useOrgAction();
  const [pending, setPending] = useState<PendingMemberChange | null>(null);
  const [roleFilter, setRoleFilter] = useState<OrgRole | "all">("all");
  const [inviting, setInviting] = useState(false);

  const saveRole = async (member: OrgMember, role: OrgRole): Promise<void> => {
    if (!await perform(async (signal) => { await client.run({ kind: "update-member", orgId: org.id, userId: member.userId, input: { role } }, signal); })) return;
    setPending(null);
    notify(`${memberDisplayName(member)}’s role is now ${roleLabel(role)}`);
    onChanged();
  };
  const chooseRole = (member: OrgMember, role: OrgRole): void => {
    if (member.userId === you.userId) setPending({ kind: "own-role", role });
    else void saveRole(member, role);
  };
  const remove = async (member: OrgMember): Promise<void> => {
    if (!await perform(async (signal) => { await client.run({ kind: "remove-member", orgId: org.id, userId: member.userId }, signal); })) return;
    setPending(null);
    if (member.userId === you.userId) { onLeft(); return; }
    notify(`${memberDisplayName(member)} was removed`);
    onChanged();
  };
  const close = (): void => { setPending(null); setError(null); };

  const columns: readonly TableColumn<OrgMember>[] = [
    { id: "name", header: "Name", sortValue: memberDisplayName, render: (member) => {
      const name = memberDisplayName(member);
      return (
        <div className="identity">
          <Initials name={name} shape="person" />
          <span className="two-lines">
            <strong>{name}{member.userId === you.userId && <span className="you"> (you)</span>}</strong>
            {member.email && member.email !== name && <small>{member.email}</small>}
          </span>
        </div>
      );
    } },
    { id: "role", header: "Role", sortValue: (member) => orgRoleRank(member.role), render: (member) => {
      const options = ORG_ROLE_META.filter(({ value }) => value === member.role || canChangeMemberRole(you.role, member.role, value));
      return options.length > 1
        ? <SelectField label={`Role for ${memberDisplayName(member)}`} variant="quiet" value={member.role} options={options} disabled={busy} onChange={(role) => { if (role !== member.role) chooseRole(member, role); }} />
        : <span className="plain-role">{roleLabel(member.role)}</span>;
    } },
    { id: "joined", header: "Joined", sortValue: (member) => Date.parse(member.joinedAt), render: (member) => formatDate(member.joinedAt) }
  ];
  const self = members.find((member) => member.userId === you.userId);
  const canInvite = roleAllows(you.role, "invites.manage");

  return (
    <>
      <PageHeader title="Members" description={`${members.length} ${members.length === 1 ? "person has" : "people have"} access to ${org.name}.`}
        actions={canInvite && <button type="button" className="button primary" disabled={isReadOnly(detail)} onClick={() => setInviting(true)}><UserPlus size={16} aria-hidden="true" />Invite people</button>} />
      {error && pending === null && <p className="error banner" role="alert">{error}</p>}
      <DataTable label="Members" searchLabel="Search by name or email" rows={roleFilter === "all" ? members : members.filter((member) => member.role === roleFilter)}
        rowKey={(member) => member.userId} columns={columns} searchText={(member) => `${member.name ?? ""} ${member.email ?? ""}`}
        defaultSort={{ columnId: "name", direction: "ascending" }}
        filters={<SelectField label="Filter by role" value={roleFilter} options={ROLE_FILTERS} onChange={setRoleFilter} />}
        empty={<EmptyState title="No one has this role" description="Choose another role to see more people." />}
        actions={(member) => {
          const isYou = member.userId === you.userId;
          if (!isYou && !canChangeMemberRole(you.role, member.role, null)) return null;
          return <RowMenu label={`Actions for ${memberDisplayName(member)}`} disabled={busy} items={[
            { label: isYou ? "Leave organisation" : "Remove from organisation", danger: true, onSelect: () => { setError(null); setPending({ kind: "remove", member }); } }
          ]} />;
        }} />
      {inviting && <InviteDialog client={client} orgId={org.id} onCreated={() => undefined} onClose={() => setInviting(false)} />}
      {pending?.kind === "own-role" && self && (
        <ConfirmDialog title={`Change your role to ${roleLabel(pending.role)}?`} confirmLabel="Change my role" busy={busy} error={error}
          description="You may not be able to change it back yourself. Another owner would have to do it." onConfirm={() => void saveRole(self, pending.role)} onClose={close} />
      )}
      {pending?.kind === "remove" && (
        <ConfirmDialog busy={busy} error={error} onConfirm={() => void remove(pending.member)} onClose={close}
          {...(pending.member.userId === you.userId
            ? { title: `Leave ${org.name}?`, confirmLabel: "Leave organisation", description: "You lose access straight away and need a new invite to return." }
            : { title: `Remove ${memberDisplayName(pending.member)}?`, confirmLabel: "Remove from organisation", description: `They lose access to ${org.name} straight away and need a new invite to return.` })} />
      )}
    </>
  );
}
