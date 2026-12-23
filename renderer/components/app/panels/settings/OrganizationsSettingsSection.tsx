import { useState } from "react";
import { Building2, Check, ExternalLink, Link2, MoreHorizontal, Plus, RefreshCw } from "lucide-react";
import { accountClient } from "@/components/app/clients/accountClient";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useOrganizationDetail } from "@/components/app/hooks/useOrganizationDetail";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { isOrgAdminRole, orgRefKey, roleDescription, serverDisplayHost } from "@/components/app/logic/organizations/orgSelection";
import { orgWebAdminUrl } from "@/components/app/logic/organizations/orgWebAdmin";
import { roleLabel } from "@shared/org-server/memberPresentation";
import { SettingsCard, SettingsCardRow, SettingsSectionHeader } from "./settingsUi";
import { OrgActivityPanel } from "./organizations/OrgActivityPanel";
import { OrgCreateDialog } from "./organizations/OrgCreateDialog";
import { OrgGovernancePanel } from "./organizations/OrgGovernancePanel";
import { OrgInsightsPanel } from "./organizations/OrgInsightsPanel";
import { OrgJoinDialog } from "./organizations/OrgJoinDialog";
import { OrgLibraryPanel } from "./organizations/OrgLibraryPanel";
import { OrgMembersPanel } from "./organizations/OrgMembersPanel";
import { OrgOnboardingView } from "./organizations/OrgOnboardingView";
import { OrgServersPanel } from "./organizations/OrgServersPanel";
import type { OrgSettingsTab } from "@/components/app/types/organizations.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isAccountAdmin } from "@shared/account/roles";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { roleAllows } from "@shared/org-server/roles";

export function OrganizationsSettingsSection() {
  const account = useAccount();
  const isClerkAdmin = isAccountAdmin(account);
  const { view, loading, pending, error, orgs, selected, selectOrg, request } = useOrganizationPorts();
  const detailState = useOrganizationDetail(selected);
  const [tab, setTab] = useState<OrgSettingsTab>("library");
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const signedIn = view?.signedIn ?? false;
  const servers = view?.servers ?? [];
  const defaultServer = selected?.server ?? servers[0]?.origin ?? NORA_CLOUD_ORG_SERVER_URL;
  const isOrgAdmin = selected ? isOrgAdminRole(selected.org.role) : false;
  const showAdminUi = isClerkAdmin || isOrgAdmin;
  const activeTab: OrgSettingsTab = !showAdminUi && tab === "servers" ? "library" : tab;
  const hasMultipleServersWithOrgs = new Set(orgs.map((entry) => entry.server)).size > 1;
  const canManageInvites = detailState.detail ? roleAllows(detailState.detail.you.role, "invites.manage") : false;

  const webAdminUrl = selected ? orgWebAdminUrl(selected, activeTab) : null;

  const openWebAdmin = (url: string): void => {
    setLocalError(null);
    void noraSystemClient.openExternalUrl(url).catch((cause: unknown) => {
      setLocalError(readIpcErrorMessage(cause, "Could not open your browser."));
    });
  };

  const openSignIn = (): void => {
    setLocalError(null);
    void accountClient.open("manage").catch((cause: unknown) => {
      setLocalError(readIpcErrorMessage(cause, "Could not open sign in."));
    });
  };

  const refreshAll = async (): Promise<void> => {
    await request({ kind: "refresh" });
    await detailState.refresh();
  };

  const handleAddServer = async (address: string): Promise<string | null> => {
    const outcome = await request({ kind: "add-server", server: address });
    return outcome.ok ? null : outcome.message;
  };

  const handleRemoveServer = async (origin: string): Promise<string | null> => {
    const outcome = await request({ kind: "remove-server", server: origin });
    return outcome.ok ? null : outcome.message;
  };

  const activeError = localError ?? error;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <SettingsSectionHeader
          title="Organisations"
          icon={Building2}
          description="Work together by sharing bots, workflows and apps with your team."
        />
        {signedIn ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground"
              disabled={pending || detailState.loading}
              aria-label="Refresh organisations"
              tooltip="Refresh"
              onClick={() => void refreshAll()}
            >
              <RefreshCw className={`size-4 ${pending || detailState.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            </Button>
            {orgs.length > 0 ? (
              <PopoverMenu
                align="end"
                widthClassName="w-60"
                label="Organisation actions"
                trigger={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground"
                    aria-label="Organisation actions"
                    tooltip="More options"
                  >
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                  </Button>
                }
              >
                {orgs.length > 1 ? (
                  <>
                    <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Switch organisation
                    </div>
                    {orgs.map((entry) => {
                      const key = orgRefKey({ server: entry.server, orgId: entry.org.id });
                      const isActive = selected !== null && orgRefKey({ server: selected.server, orgId: selected.org.id }) === key;
                      return (
                        <PopoverMenuItem
                          key={key}
                          onSelect={() => {
                            selectOrg({ server: entry.server, orgId: entry.org.id });
                          }}
                        >
                          <span className="flex w-full items-center justify-between gap-2">
                            <span className="truncate">
                              {entry.org.name}
                              {hasMultipleServersWithOrgs && !entry.isNoraCloud ? ` · ${entry.serverName}` : ""}
                            </span>
                            {isActive ? <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" /> : null}
                          </span>
                        </PopoverMenuItem>
                      );
                    })}
                    <div className="my-1 border-t border-border/60" />
                  </>
                ) : null}
                <PopoverMenuItem onSelect={() => setJoinOpen(true)}>
                  <Link2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  Join another organisation…
                </PopoverMenuItem>
                <PopoverMenuItem onSelect={() => setCreateOpen(true)}>
                  <Plus className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  Create another organisation…
                </PopoverMenuItem>
              </PopoverMenu>
            ) : null}
          </div>
        ) : null}
      </div>

      {activeError ? <p role="alert" className="text-sm text-destructive">{activeError}</p> : null}

      {loading && !view ? (
        <SettingsCard label="Loading organisations">
          <div className="px-5 py-6 text-sm text-muted-foreground">Loading organisations…</div>
        </SettingsCard>
      ) : !signedIn ? (
        <SettingsCard label="Sign in required">
          <SettingsCardRow
            title="Sign in to join your team"
            description="Sign in to your Nora account to join an organisation and use your team's shared bots, workflows and apps."
            control={<Button type="button" size="sm" onClick={openSignIn}>Sign in</Button>}
          />
        </SettingsCard>
      ) : orgs.length === 0 ? (
        <div className="space-y-6">
          <OrgOnboardingView
            isAdmin={isClerkAdmin}
            pending={pending}
            onCreateOpen={() => setCreateOpen(true)}
            onAddServer={handleAddServer}
            onJoined={() => { void request({ kind: "refresh" }); }}
          />
          {isClerkAdmin ? (
            <OrgServersPanel
              servers={servers}
              pending={pending}
              onAddServer={handleAddServer}
              onRemoveServer={handleRemoveServer}
              onRefresh={refreshAll}
            />
          ) : null}
        </div>
      ) : selected ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/70 bg-card px-4 py-3.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="truncate text-sm font-semibold text-foreground">{selected.org.name}</div>
                {showAdminUi ? (
                  <Badge variant="outline" className="font-mono text-[11px] font-normal text-muted-foreground">
                    {serverDisplayHost(selected.server)}
                  </Badge>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>Your role:</span>
                <Badge variant="secondary" className="text-[11px]">{roleLabel(selected.org.role)}</Badge>
                <span>{roleDescription(selected.org.role)}</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              {webAdminUrl ? (
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => openWebAdmin(webAdminUrl)}>
                  Manage in browser
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </Button>
              ) : null}
              {detailState.detail ? (
                <div className="text-xs text-muted-foreground">
                  {detailState.detail.members.length} {detailState.detail.members.length === 1 ? "member" : "members"} ·{" "}
                  {detailState.library.length} {detailState.library.length === 1 ? "shared item" : "shared items"}
                </div>
              ) : null}
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={(next) => setTab(next as OrgSettingsTab)} className="space-y-4">
            <TabsList aria-label="Organisation sections">
              <TabsTrigger value="library">Library</TabsTrigger>
              <TabsTrigger value="members">{canManageInvites ? "Members & invites" : "Members"}</TabsTrigger>
              <TabsTrigger value="insights">Insights</TabsTrigger>
              <TabsTrigger value="governance">Governance</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
              {showAdminUi ? <TabsTrigger value="servers">Servers</TabsTrigger> : null}
            </TabsList>

            {detailState.error && activeTab !== "servers" ? (
              <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                <span>{detailState.error}</span>
                <Button type="button" variant="outline" size="sm" onClick={() => void detailState.refresh()}>Retry</Button>
              </div>
            ) : null}

            <TabsContent value="library" className="mt-0">
              {detailState.detail ? (
                <OrgLibraryPanel
                  selected={selected}
                  detail={detailState.detail}
                  items={detailState.library}
                  onRefresh={detailState.refreshLibrary}
                />
              ) : detailState.loading ? (
                <div className="py-6 text-sm text-muted-foreground">Loading library…</div>
              ) : null}
            </TabsContent>

            <TabsContent value="members" className="mt-0">
              {detailState.detail ? (
                <OrgMembersPanel
                  selected={selected}
                  detail={detailState.detail}
                  invites={detailState.invites}
                  onChanged={async () => {
                    await request({ kind: "refresh" });
                    await detailState.refresh();
                  }}
                  onLeft={() => {
                    selectOrg(null);
                    void request({ kind: "refresh" });
                  }}
                />
              ) : detailState.loading ? (
                <div className="py-6 text-sm text-muted-foreground">Loading members…</div>
              ) : null}
            </TabsContent>

            <TabsContent value="insights" className="mt-0">
              <OrgInsightsPanel selected={selected} />
            </TabsContent>

            <TabsContent value="governance" className="mt-0">
              {detailState.detail ? (
                <OrgGovernancePanel selected={selected} detail={detailState.detail} />
              ) : detailState.loading ? (
                <div className="py-6 text-sm text-muted-foreground">Loading governance…</div>
              ) : null}
            </TabsContent>

            <TabsContent value="activity" className="mt-0">
              {detailState.detail ? (
                <OrgActivityPanel
                  events={detailState.activity}
                  members={detailState.detail.members}
                  hasMore={detailState.activityNextBefore !== null}
                  loadingMore={detailState.loadingMoreActivity}
                  onLoadMore={detailState.loadMoreActivity}
                />
              ) : detailState.loading ? (
                <div className="py-6 text-sm text-muted-foreground">Loading activity…</div>
              ) : null}
            </TabsContent>

            {showAdminUi ? (
              <TabsContent value="servers" className="mt-0">
                <OrgServersPanel
                  servers={servers}
                  pending={pending}
                  onAddServer={handleAddServer}
                  onRemoveServer={handleRemoveServer}
                  onRefresh={refreshAll}
                />
              </TabsContent>
            ) : null}
          </Tabs>
        </div>
      ) : null}

      <OrgCreateDialog
        open={createOpen}
        servers={servers}
        defaultServer={defaultServer}
        onClose={() => setCreateOpen(false)}
        onCreated={(ref) => {
          selectOrg(ref);
          void request({ kind: "refresh" });
        }}
      />

      <OrgJoinDialog
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        onAccepted={() => { void request({ kind: "refresh" }); }}
      />
    </div>
  );
}
