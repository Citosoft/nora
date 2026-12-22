import { useState, type FormEvent } from "react";
import { AlertTriangle, Check, Copy, Link2, LogOut, Pencil, Plus, Trash2, UserMinus } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { isOrgAdminRole, memberDisplayName, ORG_ROLE_META, roleLabel } from "@/components/app/logic/organizations/orgSelection";
import { SettingsCard, SettingsCardRow } from "@/components/app/panels/settings/settingsUi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { OrgMembersPanelProps } from "@/components/app/types/organizations.types";
import { isAccountAdmin } from "@shared/account/roles";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { buildInviteLink } from "@shared/org-server/inviteLinks";
import { emailDomainSchema, inviteEmailSchema } from "@shared/org-server/organizations";
import { canChangeMemberRole, ORG_ROLES, roleAllows } from "@shared/org-server/roles";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import { OrgModalFrame } from "./OrgModalFrame";

const EMAIL_INVITE_ROLES: readonly Exclude<OrgRole, "owner">[] = ["member", "builder", "admin"];
const REUSABLE_LINK_ROLES: readonly Exclude<OrgRole, "owner" | "admin">[] = ["member", "builder"];
const EXPIRY_OPTIONS: readonly { hours: number; label: string }[] = [
  { hours: 24, label: "24 hours" },
  { hours: 24 * 7, label: "7 days" },
  { hours: 24 * 30, label: "30 days" }
];

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function OrgMembersPanel({ selected, detail, invites, onChanged, onLeft }: OrgMembersPanelProps) {
  const { run } = useOrganizationPorts();
  const isClerkAdmin = isAccountAdmin(useAccount());
  const { org, you, members } = detail;
  const showAdminDiagnostics = isClerkAdmin || isOrgAdminRole(you.role);

  const [renaming, setRenaming] = useState(false);
  const [nextName, setNextName] = useState(org.name);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedOrgId, setCopiedOrgId] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [inviteMode, setInviteMode] = useState<"email" | "link">("email");
  const [inviteRole, setInviteRole] = useState<Exclude<OrgRole, "owner">>("member");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteDomain, setInviteDomain] = useState("");
  const [inviteExpiryHours, setInviteExpiryHours] = useState(24 * 7);
  const [inviteMaxUses, setInviteMaxUses] = useState("10");
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const selectInviteMode = (mode: "email" | "link"): void => {
    setInviteMode(mode);
    setError(null);
    if (mode === "link" && inviteRole === "admin") {
      setInviteRole("member");
    }
  };

  const canManageOrg = roleAllows(you.role, "org.manage");
  const canManageInvites = roleAllows(you.role, "invites.manage");
  const ownerCount = members.filter((entry) => entry.role === "owner").length;
  const isSoleOwner = you.role === "owner" && ownerCount <= 1;

  const saveRename = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const trimmed = nextName.trim();
    if (!trimmed || trimmed === org.name) {
      setRenaming(false);
      return;
    }
    setBusyKey("rename");
    setError(null);
    const outcome = await run(selected.server, { kind: "rename-org", orgId: org.id, input: { name: trimmed } });
    setBusyKey(null);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    setRenaming(false);
    await onChanged();
  };

  const leaveOrg = async (): Promise<void> => {
    if (!confirmLeave) {
      setConfirmLeave(true);
      return;
    }
    setBusyKey("leave");
    setError(null);
    const outcome = await run(selected.server, { kind: "remove-member", orgId: org.id, userId: you.userId });
    setBusyKey(null);
    if (!outcome.ok) {
      setError(outcome.message);
      setConfirmLeave(false);
      return;
    }
    setConfirmLeave(false);
    onLeft();
  };

  const deleteOrg = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (deleteConfirmName.trim() !== org.name) return;
    setBusyKey("delete-org");
    setDeleteError(null);
    const outcome = await run(selected.server, { kind: "delete-org", orgId: org.id });
    setBusyKey(null);
    if (!outcome.ok) {
      setDeleteError(outcome.message);
      return;
    }
    setDeleteOpen(false);
    setDeleteConfirmName("");
    onLeft();
  };

  const changeRole = async (userId: string, role: OrgRole): Promise<void> => {
    setBusyKey(`role:${userId}`);
    setError(null);
    const outcome = await run(selected.server, { kind: "update-member", orgId: org.id, userId, input: { role } });
    setBusyKey(null);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    await onChanged();
  };

  const removeMember = async (userId: string): Promise<void> => {
    if (confirmRemoveUserId !== userId) {
      setConfirmRemoveUserId(userId);
      return;
    }
    setBusyKey(`remove:${userId}`);
    setError(null);
    const outcome = await run(selected.server, { kind: "remove-member", orgId: org.id, userId });
    setBusyKey(null);
    setConfirmRemoveUserId(null);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    await onChanged();
  };

  const createInvite = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);
    let email: string | null = null;
    let emailDomain: string | null = null;
    let maxUsesNum = 1;
    let role: Exclude<OrgRole, "owner"> = inviteRole;

    if (inviteMode === "email") {
      const parsed = inviteEmailSchema.safeParse(inviteEmail.trim());
      if (!parsed.success) {
        setError("Enter a valid email address such as alex@acme.com.");
        return;
      }
      email = parsed.data;
    } else {
      if (role === "admin") {
        setError("Admin invites must be locked to a specific email address.");
        return;
      }
      if (inviteDomain.trim()) {
        const parsed = emailDomainSchema.safeParse(inviteDomain.trim());
        if (!parsed.success) {
          setError("Enter a valid email domain such as acme.com, or leave it blank.");
          return;
        }
        emailDomain = parsed.data;
      }
      maxUsesNum = Number.parseInt(inviteMaxUses, 10);
      if (!Number.isFinite(maxUsesNum) || maxUsesNum < 1 || maxUsesNum > ORG_LIMITS.inviteMaxUses) {
        setError(`Max uses must be between 1 and ${ORG_LIMITS.inviteMaxUses}.`);
        return;
      }
    }
    setBusyKey("create-invite");
    const outcome = await run(selected.server, {
      kind: "create-invite",
      orgId: org.id,
      input: { role, email, emailDomain, expiresInHours: inviteExpiryHours, maxUses: maxUsesNum }
    });
    setBusyKey(null);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    const url = buildInviteLink({ server: selected.server, orgId: org.id, code: outcome.value.code });
    setCreatedInviteUrl(url);
    setCopiedUrl(false);
    setInviteEmail("");
    setInviteDomain("");
    await onChanged();
  };

  const copyCreatedInvite = async (): Promise<void> => {
    if (!createdInviteUrl) return;
    try {
      await noraSystemClient.copyText(createdInviteUrl);
      setCopiedUrl(true);
    } catch {
      setError("Could not copy link to clipboard.");
    }
  };

  const copyOrgId = async (): Promise<void> => {
    try {
      await noraSystemClient.copyText(org.id);
      setCopiedOrgId(true);
    } catch {
      setError("Could not copy organisation ID.");
    }
  };

  const revokeInvite = async (inviteId: string): Promise<void> => {
    setBusyKey(`revoke:${inviteId}`);
    setError(null);
    const outcome = await run(selected.server, { kind: "revoke-invite", orgId: org.id, inviteId });
    setBusyKey(null);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    await onChanged();
  };

  const activeInvites = invites.filter((entry) => !entry.revoked);

  return (
    <div className="space-y-6">
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      <SettingsCard label="Organisation details">
        <SettingsCardRow
          title="Organisation name"
          description={
            renaming ? undefined : (
              <span className="flex flex-wrap items-center gap-2">
                <span>{org.name}</span>
                <span className="text-xs text-muted-foreground">· Your role:</span>
                <Badge variant="secondary">{roleLabel(you.role)}</Badge>
                {!selected.isNoraCloud ? (
                  <span className="text-xs text-muted-foreground">· {selected.serverName}</span>
                ) : null}
              </span>
            )
          }
          control={
            renaming ? (
              <form className="flex items-center gap-2" onSubmit={(event) => void saveRename(event)}>
                <Input
                  autoFocus
                  value={nextName}
                  maxLength={ORG_LIMITS.orgNameMaxLength}
                  disabled={busyKey === "rename"}
                  aria-label="Organisation name"
                  className="h-8 w-52 text-sm"
                  onChange={(event) => setNextName(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={busyKey === "rename" || !nextName.trim()}>
                  Save
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={busyKey === "rename"} onClick={() => { setRenaming(false); setNextName(org.name); }}>
                  Cancel
                </Button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                {canManageOrg ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => { setNextName(org.name); setRenaming(true); }}>
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Rename
                  </Button>
                ) : null}
                {!isSoleOwner ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={confirmLeave ? "text-destructive hover:text-destructive" : "text-muted-foreground"}
                    disabled={busyKey === "leave"}
                    onClick={() => void leaveOrg()}
                  >
                    <LogOut className="size-3.5" aria-hidden="true" />
                    {confirmLeave ? "Confirm leave" : "Leave"}
                  </Button>
                ) : null}
              </div>
            )
          }
        />
        {showAdminDiagnostics ? (
          <SettingsCardRow
            title={
              <span className="flex items-center gap-2">
                <span>Admin diagnostics</span>
                <Badge variant="outline" className="text-[11px]">{roleLabel(you.role)}</Badge>
              </span>
            }
            description={
              <span className="block space-y-0.5 text-xs text-muted-foreground">
                <span className="block">
                  Organisation ID: <code className="font-mono text-[11px] text-foreground">{org.id}</code>
                </span>
                <span className="block break-all">
                  Server: {selected.serverName} (<code className="font-mono text-[11px]">{selected.server}</code>)
                </span>
              </span>
            }
            control={
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => void copyOrgId()}>
                {copiedOrgId ? <Check className="size-3.5 text-emerald-500" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                {copiedOrgId ? "Copied ID" : "Copy ID"}
              </Button>
            }
          />
        ) : null}
      </SettingsCard>

      <section aria-labelledby="org-members-heading" className="space-y-3">
        <div>
          <h3 id="org-members-heading" className="text-sm font-medium text-foreground">
            Members ({members.length})
          </h3>
          <p className="text-xs text-muted-foreground">
            {ORG_ROLE_META.map((meta) => `${meta.label}: ${meta.description}`).join(" ")}
          </p>
        </div>
        <SettingsCard label="Members">
          {members.map((member) => {
            const isYou = member.userId === you.userId;
            const roleChoices = ORG_ROLES.filter((role) =>
              role === member.role || (!isYou && canChangeMemberRole(you.role, member.role, role))
            );
            const canEditRole = !isYou && roleChoices.length > 1;
            const canRemove = !isYou && canChangeMemberRole(you.role, member.role, null);
            const rowBusy = busyKey === `role:${member.userId}` || busyKey === `remove:${member.userId}`;
            return (
              <SettingsCardRow
                key={member.userId}
                title={
                  <span className="flex items-center gap-2">
                    <span className="truncate">{memberDisplayName(member)}</span>
                    {isYou ? <Badge variant="outline" className="text-[11px]">You</Badge> : null}
                  </span>
                }
                description={
                  <span className="text-xs text-muted-foreground">
                    {member.email && member.name ? `${member.email} · ` : ""}Joined {formatShortDate(member.joinedAt)}
                  </span>
                }
                control={
                  <div className="flex items-center gap-2">
                    {canEditRole ? (
                      <Select
                        aria-label={`Role for ${memberDisplayName(member)}`}
                        value={member.role}
                        disabled={rowBusy}
                        className="h-8 w-28 text-xs"
                        onChange={(event) => void changeRole(member.userId, event.target.value as OrgRole)}
                      >
                        {roleChoices.map((role) => (
                          <option key={role} value={role}>{roleLabel(role)}</option>
                        ))}
                      </Select>
                    ) : (
                      <Badge variant="secondary">{roleLabel(member.role)}</Badge>
                    )}
                    {canRemove ? (
                      <Button
                        type="button"
                        variant={confirmRemoveUserId === member.userId ? "outline" : "ghost"}
                        size="sm"
                        className={confirmRemoveUserId === member.userId ? "h-8 border-destructive/40 text-xs text-destructive hover:text-destructive" : "size-8 p-0 text-muted-foreground hover:text-destructive"}
                        disabled={rowBusy}
                        aria-label={`Remove ${memberDisplayName(member)}`}
                        tooltip={confirmRemoveUserId === member.userId ? undefined : "Remove member"}
                        onClick={() => void removeMember(member.userId)}
                      >
                        {confirmRemoveUserId === member.userId ? "Confirm" : <UserMinus className="size-3.5" aria-hidden="true" />}
                      </Button>
                    ) : null}
                  </div>
                }
              />
            );
          })}
        </SettingsCard>
      </section>

      {canManageInvites ? (
        <section aria-labelledby="org-invites-heading" className="space-y-3">
          <div>
            <h3 id="org-invites-heading" className="text-sm font-medium text-foreground">Invite links</h3>
            <p className="text-xs text-muted-foreground">
              {inviteMode === "email"
                ? "Create a single-use invite link locked to a teammate's verified email address."
                : "Create a reusable link for multiple teammates. Restrict it to your email domain if possible; admin invites require a specific email."}
            </p>
          </div>
          <SettingsCard label="Invite links">
            <div className="space-y-3 px-5 py-4">
              <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5" role="group" aria-label="Invite type">
                <button
                  type="button"
                  aria-pressed={inviteMode === "email"}
                  className={inviteMode === "email"
                    ? "rounded px-2.5 py-1 text-xs font-medium bg-background text-foreground shadow-xs"
                    : "rounded px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"}
                  onClick={() => selectInviteMode("email")}
                >
                  Specific email
                </button>
                <button
                  type="button"
                  aria-pressed={inviteMode === "link"}
                  className={inviteMode === "link"
                    ? "rounded px-2.5 py-1 text-xs font-medium bg-background text-foreground shadow-xs"
                    : "rounded px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"}
                  onClick={() => selectInviteMode("link")}
                >
                  Reusable link
                </button>
              </div>

              <form className="grid gap-3 sm:grid-cols-4" onSubmit={(event) => void createInvite(event)}>
                {inviteMode === "email" ? (
                  <label className="space-y-1 text-xs sm:col-span-2">
                    <span className="font-medium text-muted-foreground">Email address</span>
                    <Input
                      type="email"
                      required
                      value={inviteEmail}
                      disabled={busyKey === "create-invite"}
                      placeholder="alex@acme.com"
                      className="h-9 text-xs"
                      onChange={(event) => setInviteEmail(event.target.value)}
                    />
                  </label>
                ) : (
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">Email domain (optional)</span>
                    <Input
                      value={inviteDomain}
                      disabled={busyKey === "create-invite"}
                      placeholder="acme.com"
                      className="h-9 text-xs"
                      onChange={(event) => setInviteDomain(event.target.value)}
                    />
                  </label>
                )}
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Role</span>
                  <Select
                    aria-label="Invite role"
                    value={inviteRole}
                    disabled={busyKey === "create-invite"}
                    className="h-9 text-xs"
                    onChange={(event) => setInviteRole(event.target.value as Exclude<OrgRole, "owner">)}
                  >
                    {(inviteMode === "email" ? EMAIL_INVITE_ROLES : REUSABLE_LINK_ROLES).map((role) => (
                      <option key={role} value={role}>{roleLabel(role)}</option>
                    ))}
                  </Select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Expires in</span>
                  <Select
                    aria-label="Invite expiry"
                    value={String(inviteExpiryHours)}
                    disabled={busyKey === "create-invite"}
                    className="h-9 text-xs"
                    onChange={(event) => setInviteExpiryHours(Number(event.target.value))}
                  >
                    {EXPIRY_OPTIONS.map((option) => (
                      <option key={option.hours} value={String(option.hours)}>{option.label}</option>
                    ))}
                  </Select>
                </label>
                {inviteMode === "link" ? (
                  <div className="flex items-end gap-2">
                    <label className="w-20 space-y-1 text-xs">
                      <span className="font-medium text-muted-foreground">Max uses</span>
                      <Input
                        type="number"
                        min={1}
                        max={ORG_LIMITS.inviteMaxUses}
                        value={inviteMaxUses}
                        disabled={busyKey === "create-invite"}
                        className="h-9 text-xs"
                        onChange={(event) => setInviteMaxUses(event.target.value)}
                      />
                    </label>
                    <Button type="submit" size="sm" className="h-9 flex-1 gap-1" disabled={busyKey === "create-invite"}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      Create link
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-end sm:col-span-4">
                    <Button type="submit" size="sm" className="h-9 gap-1" disabled={busyKey === "create-invite" || !inviteEmail.trim()}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      Create invite link
                    </Button>
                  </div>
                )}
              </form>

              {createdInviteUrl ? (
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-foreground">New invite link (shown once)</div>
                      <div className="mt-0.5 break-all font-mono text-xs text-muted-foreground">{createdInviteUrl}</div>
                    </div>
                    <Button type="button" size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={() => void copyCreatedInvite()}>
                      {copiedUrl ? <Check className="size-3.5 text-emerald-500" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                      {copiedUrl ? "Copied" : "Copy link"}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            {activeInvites.length === 0 ? (
              <div className="px-5 py-4 text-xs text-muted-foreground">No active invite links.</div>
            ) : (
              activeInvites.map((invite) => {
                const expired = new Date(invite.expiresAt).getTime() <= Date.now();
                const exhausted = invite.uses >= invite.maxUses;
                return (
                  <SettingsCardRow
                    key={invite.id}
                    title={
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        <Link2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>{roleLabel(invite.role)} invite</span>
                        {invite.email ? <Badge variant="outline" className="text-[11px]">{invite.email}</Badge> : null}
                        {invite.emailDomain ? <Badge variant="outline" className="text-[11px]">@{invite.emailDomain}</Badge> : null}
                        {!invite.email && !invite.emailDomain ? <Badge variant="outline" className="text-[11px]">Anyone with link</Badge> : null}
                        {expired ? <Badge variant="secondary" className="text-[11px]">Expired</Badge> : null}
                        {!expired && exhausted ? <Badge variant="secondary" className="text-[11px]">Used up</Badge> : null}
                      </span>
                    }
                    description={
                      <span className="text-xs text-muted-foreground">
                        {invite.uses} / {invite.maxUses} uses · Expires {formatShortDate(invite.expiresAt)}
                      </span>
                    }
                    control={
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-destructive"
                        disabled={busyKey === `revoke:${invite.id}`}
                        onClick={() => void revokeInvite(invite.id)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Revoke
                      </Button>
                    }
                  />
                );
              })
            )}
          </SettingsCard>
        </section>
      ) : null}

      {canManageOrg ? (
        <section aria-labelledby="org-danger-heading" className="space-y-3">
          <div>
            <h3 id="org-danger-heading" className="text-sm font-medium text-destructive">Danger zone</h3>
            <p className="text-xs text-muted-foreground">
              Permanent actions that affect every member of this organisation.
            </p>
          </div>
          <SettingsCard label="Danger zone">
            <SettingsCardRow
              title="Delete organisation"
              description="Permanently remove this organisation, its shared library, active invites and activity log. Members keep any items they already installed locally."
              control={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => { setDeleteConfirmName(""); setDeleteError(null); setDeleteOpen(true); }}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete organisation
                </Button>
              }
            />
          </SettingsCard>
        </section>
      ) : null}

      {canManageOrg ? (
        <OrgModalFrame
          open={deleteOpen}
          busy={busyKey === "delete-org"}
          icon={AlertTriangle}
          eyebrow="Permanent action"
          title={`Delete ${org.name}`}
          description="This permanently removes the organisation, its shared library, active invite links and activity history for all members."
          onClose={() => setDeleteOpen(false)}
        >
          <form onSubmit={(event) => void deleteOrg(event)} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4 px-6 py-5">
              <p className="text-xs leading-5 text-muted-foreground">
                Members who already installed bots, workflows or apps from this organisation will keep their local copies, but the organisation itself cannot be recovered.
              </p>
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-foreground">
                  Type <span className="font-semibold">{org.name}</span> to confirm
                </span>
                <Input
                  autoFocus
                  value={deleteConfirmName}
                  disabled={busyKey === "delete-org"}
                  placeholder={org.name}
                  onChange={(event) => { setDeleteConfirmName(event.target.value); setDeleteError(null); }}
                />
              </label>
              {deleteError ? <p role="alert" className="text-xs text-destructive">{deleteError}</p> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" disabled={busyKey === "delete-org"} onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="outline"
                className="border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90 hover:text-destructive-foreground"
                disabled={busyKey === "delete-org" || deleteConfirmName.trim() !== org.name}
              >
                {busyKey === "delete-org" ? "Deleting…" : "Delete organisation"}
              </Button>
            </DialogFooter>
          </form>
        </OrgModalFrame>
      ) : null}
    </div>
  );
}
