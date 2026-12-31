import { HOME_TRIAGE_SETTING } from "@/components/app/constants/homeTriage";
import { assembleSignedInCenterContentBuild } from "@/components/app/logic/assembleSignedInCenterContentBuild";
import { assembleSignedInChangesPanelSectionBuild } from "@/components/app/logic/assembleSignedInChangesPanelSectionBuild";
import { assembleSignedInWorkspaceSidebarBuild } from "@/components/app/logic/assembleSignedInWorkspaceSidebarBuild";
import { buildAppToolsProps } from "@/components/app/logic/buildAppToolsProps";
import { buildTitleBarProps } from "@/components/app/logic/buildTitleBarProps";
import type { AppShellSignedInAssemblySources } from "@/components/app/types/appShellSignedInAssemblySources.types";
import type { ChangesColumnPorts } from "@/components/app/types/changesColumnPorts.types";
import type { ChromeShellPorts } from "@/components/app/types/chromeShellPorts.types";
import type { ModalClusterPorts } from "@/components/app/types/modalClusterPorts.types";
import type { SessionCenterPorts } from "@/components/app/types/sessionCenterPorts.types";
import type { WorkspaceSidebarPorts } from "@/components/app/types/workspaceSidebarPorts.types";
import type { AppChromeShellComposeSlice } from "@/components/app/types/appChromeShellComposeSlice.types";
import type { AppModalDialogsBuildDeps } from "@/components/app/types/appModalDialogsBuild.types";
import type { ForgeCredentials } from "@shared/appTypes";
import type { ThreadForgeClient } from "@/components/app/types/threadForge.types";
import type { CenterDiffPorts } from "@/components/app/types/centerDiff.types";
import { availableThreadBackdrop } from "@shared/thread-backdrop/settings";
import { noraIntegrationClient } from "@/components/app/clients/noraIntegrationClient";
import { noraToolingManagementClient } from "@/components/app/clients/noraToolingManagementClient";

/** Session center surface fields (terminal dock theme + tabs/editor slices) without center-column build deps. */
export const buildSessionCenterSurfacePortsFromAssembly = (
  a: AppShellSignedInAssemblySources,
  openCreateIssue: () => void = () => {}
): Omit<SessionCenterPorts, "centerContentBuild"> => ({
  forgeItems: {
    projectId: a.core.snapshot.project?.id ?? null,
    overview: a.forge.forgeOverview,
    loading: a.forge.isLoadingForgeOverview,
    refresh: a.forge.refreshForgeOverview,
    reconnect: (provider) => {
      void a.forge.connectForgeAccount(provider);
    },
    readDetail: (projectId, kind, item) => {
      const repo = a.forge.forgeOverview?.repo;
      if (projectId !== a.core.snapshot.project?.id || !repo) return Promise.reject(new Error("This item’s workspace is no longer active."));
      return noraIntegrationClient.getForgeWorkItemDetail(projectId, kind, item.number, {
        githubToken: a.workspaceSidebarRest.githubToken,
        gitlabToken: a.workspaceSidebarRest.gitlabToken,
        gitlabHost: a.workspaceSidebarRest.gitlabHost,
        forgeRepoHostOverride: repo.provider === "gitlab" ? repo.host : null,
        forgeRepoFullNameOverride: repo.provider === "gitlab" ? repo.fullName : null
      });
    },
    openCreatePullRequest: () => a.modalExtras.setIsCreatePullRequestDialogOpen(true),
    openCreateIssue,
    createIssue: async (projectId, payload) => {
      const repo = a.forge.forgeOverview?.repo;
      if (projectId !== a.core.snapshot.project?.id || !repo) {
        throw new Error("Connect a GitHub or GitLab repository before creating an issue.");
      }
      const detail = await noraIntegrationClient.createForgeIssue(projectId, payload, {
        githubToken: a.workspaceSidebarRest.githubToken,
        gitlabToken: a.workspaceSidebarRest.gitlabToken,
        gitlabHost: a.workspaceSidebarRest.gitlabHost,
        forgeRepoHostOverride: repo.provider === "gitlab" ? repo.host : null,
        forgeRepoFullNameOverride: repo.provider === "gitlab" ? repo.fullName : null
      });
      a.forgeWorkItemMutators.setForgeWorkItemDetail(detail);
      a.forgeWorkItemMutators.setForgeWorkItemDetailErrorMessage(null);
      const override = repo.provider === "gitlab" ? { host: repo.host, fullName: repo.fullName } : null;
      a.centerTabs.openForgeViewer(projectId, "issue", detail.item.number, `#${detail.item.number} ${detail.item.title}`, override);
      a.forge.refreshForgeOverview();
      return detail;
    },
    showList: () => a.core.setUiState((current) => ({ ...current, focusedForgeViewerTabId: null })),
    openIntegrations: () => a.core.openSettingsPage("integrations"),
    open: (projectId, kind, item) => {
      if (projectId !== a.core.snapshot.project?.id) return;
      a.sessionSurface.setActiveWorkspaceContentTab(null);
      a.sessionSurface.workspaceSessionViews.setActiveViewId(null);
      a.workspaceContent.setTaskEditorState(null);
      a.workspaceContent.setIsTaskBoardOpen(false);
      a.workspaceContent.setIsSpecBrowserOpen(false);
      a.workspaceContent.setIsNoteBrowserOpen(false);
      const repo = a.forge.forgeOverview?.repo;
      const override = repo?.provider === "gitlab" ? { host: repo.host, fullName: repo.fullName } : null;
      a.centerTabs.openForgeViewer(projectId, kind, item.number, `${kind === "pull_request" && repo?.provider === "gitlab" ? "!" : "#"}${item.number} ${item.title}`, override);
    }
  },
  onOpenThreadSettings: () => a.core.openSettingsPage("threads"),
  onOpenBotSettings: () => a.core.openSettingsPage("bots"),
  onOpenConnectorSettings: () => a.core.openSettingsPage("mcp"),
  providerSetup: {
    agentCatalog: a.core.snapshot.agentCatalog,
    refreshAgentCatalog: async () => { await a.core.safely(() => noraToolingManagementClient.refreshToolCatalog()); },
    openProviderSettings: () => a.core.openSettingsPage("cli")
  },
  sessionSurface: a.sessionSurface,
  centerTabs: a.centerTabs,
  resolvedTheme: a.core.resolvedTheme,
  terminalThemeId: a.sessionSurface.terminalThemeId,
  terminalFontId: a.sessionSurface.terminalFontId,
  threadBackdrop: availableThreadBackdrop(a.core.appSettings)
});

export const buildSessionCenterPortsFromAssembly = (
  a: AppShellSignedInAssemblySources,
  openCreateIssue: () => void = () => {}
): SessionCenterPorts => ({
  ...buildSessionCenterSurfacePortsFromAssembly(a, openCreateIssue),
  centerContentBuild: assembleSignedInCenterContentBuild(a)
});

export const buildChangesColumnPortsFromAssembly = (
  a: AppShellSignedInAssemblySources,
  centerDiff: Pick<CenterDiffPorts, "openWorkspaceDiff" | "openChangeDiff">,
  memoryWorkspace: ChangesColumnPorts["memoryWorkspace"]
): ChangesColumnPorts => ({
  memoryWorkspace,
  instructionsWorkspace: a.core.snapshot.project ? {
    projectId: a.core.snapshot.project.id,
    rootPath: a.core.snapshot.changesRoot || a.core.snapshot.project.rootPath
  } : null,
  forge: a.forge,
  forgeWorkItemMutators: a.forgeWorkItemMutators,
  vercel: a.vercel,
  gitBranches: a.gitBranches,
  changesFileHandlers: a.changesFileHandlers,
  changesPanelSectionBuild: assembleSignedInChangesPanelSectionBuild(a, centerDiff)
});

export const buildModalClusterPorts = (modalDialogs: AppModalDialogsBuildDeps): ModalClusterPorts => ({
  modalDialogs
});

export const buildWorkspaceSidebarPortsFromAssembly = (a: AppShellSignedInAssemblySources, chrome: AppChromeShellComposeSlice, threadForge: ThreadForgeClient, forgeCredentials: ForgeCredentials): WorkspaceSidebarPorts => {
  return {
    onError: a.core.captureError,
    sidebarBuild: assembleSignedInWorkspaceSidebarBuild(a),
    utilities: {
      status: chrome.workspaceStatus,
      updates: chrome.updateIndicators,
      appTools: { ...buildAppToolsProps(buildTitleBarProps(chrome.titleBar)),
        onOpenHomeTerminal: () => { void a.chromeShell.focusLocalTerminalDock(); }
      }
    },
    threadForge,
    forgeCredentials,
    recentWorkspaces: chrome.titleBar.recentWorkspaces,
    onOpenRecentWorkspace: chrome.titleBar.handleOpenRecentWorkspace,
    onOpenIntegrationsSettings: () => a.core.openSettingsPage("integrations"),
    onOpenHomeTriageSettings: () => a.core.openSettingsPage(HOME_TRIAGE_SETTING.group, HOME_TRIAGE_SETTING.title),
    onOpenRemoteAccessSettings: () => a.core.openSettingsPage("remoteAccess"),
    onOpenDevicesSettings: (title) => a.core.openSettingsPage("devices", title),
    onOpenUpdatesSettings: () => a.core.openSettingsPage("updates")
  };
};

export const buildChromeShellPorts = (
  compose: AppChromeShellComposeSlice,
  sources: AppShellSignedInAssemblySources["chromeShell"]
): ChromeShellPorts => ({
  compose,
  sources
});
