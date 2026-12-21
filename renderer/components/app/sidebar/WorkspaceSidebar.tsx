import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { useEffect, useMemo, useState } from "react";
import { effectiveBots, knownBotIds } from "@shared/bots/catalog";
import { NewGroupDialog } from "@/components/app/panels/bots/NewGroupDialog";
import type { GroupRequest } from "@shared/types/bots/bots.types";
import { CalendarDays, Home, Plus, RefreshCcw, Search } from "lucide-react";
import type { BotsHomePage } from "@/components/app/types/routineCalendar.types";
import type { WorkspaceSidebarProps } from "@/components/app/types/sidebarNavigation.types";
import type { WorkspaceToolId } from "@/components/app/types/workspaceNavigation.types";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime, useWorkspaceSidebarUi } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useThreadNavigationPorts } from "@/components/app/hooks/useThreadNavigationPorts";
import { useWorkflowLaunch } from "@/components/app/hooks/useWorkflowLaunch";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { useObsidianDocuments } from "@/components/app/hooks/useObsidianDocuments";
import { createQuickTerminalDialogDefaults, createQuickTerminalPayload } from "@/components/app/logic/terminalQuickLaunch";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";
import { buildWorkspaceGroups } from "@/components/app/logic/workspaceGroups";
import { resolveWorkspaceSidebarView } from "@/components/app/logic/workspace-navigation/routes";
import { getSidebarSearchConfig } from "@/components/app/logic/workspace-navigation/toolSidebars";
import { ThreadNavigation } from "@/components/app/panels/threads/ThreadNavigation";
import { SidebarSharedThreads } from "./SidebarSharedThreads";
import { WorkspaceUtilities } from "@/components/app/sidebar/WorkspaceUtilities";
import { WorkspaceActions } from "@/components/app/sidebar/workspace-navigation/WorkspaceActions";
import { WorkspaceSwitcher } from "@/components/app/sidebar/workspace-navigation/WorkspaceSwitcher";
import { WorkspaceStatusIndicator } from "@/components/app/sidebar/workspace-navigation/WorkspaceStatusIndicator";
import { BotNavigation } from "@/components/app/panels/bots/BotNavigation";
import { InboxSidebar } from "@/components/app/panels/inbox/InboxSidebar";
import { AppsSidebar } from "@/components/app/panels/apps/AppsSidebar";
import { useOptionalWorkspaceFiles } from "@/components/app/context/workspaceFilesContext";
import { WorkspaceToolSidebar } from "@/components/app/panels/workspace-tools/sidebars/WorkspaceToolSidebar";
import { CreateWorktreeDialog } from "@/components/app/panels/workspace-tools/worktrees/CreateWorktreeDialog";
import { NewFileDialog } from "@/components/app/panels/files/NewFileDialog";
import { BotEditorDialog } from "@/components/app/panels/settings/bots/BotEditorDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

function isWorkspaceToolView(view: string): view is WorkspaceToolId {
  return view !== "threads" && view !== "bots" && view !== "inbox" && view !== "apps" && view !== "mobile";
}

export function WorkspaceSidebar({ previewView }: WorkspaceSidebarProps = {}) {
  const snapshot = useCanonicalAppSnapshot();
  const native = useNativeRuntimePorts();
  const navigation = useWorkspaceNavigation();
  const workspaceFiles = useOptionalWorkspaceFiles();
  const { showHome } = useThreadNavigationPorts();
  const { forgeItems } = useSessionCenterPorts();
  const { openDesigner } = useWorkflowLaunch();
  const { recentWorkspaces, onOpenRecentWorkspace } = useWorkspaceSidebarPorts();
  const { removingWorkspaceRoots, isCreatingNote, isCreatingSpec, isCreatingTask, terminalQuickLaunchDefaults } = useWorkspaceSidebarRuntime();
  const { collapsed: sidebarCollapsed, onToggleCollapsed } = useWorkspaceSidebarUi();
  const collapsed = previewView ? false : sidebarCollapsed;
  const actions = useWorkspaceSidebarActions();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [botEditor, setBotEditor] = useState(0);
  const [groupDialog, setGroupDialog] = useState(false);
  const [worktreeDialog, setWorktreeDialog] = useState(false);
  const [newFileDialog, setNewFileDialog] = useState(false);

  const workspaces = useMemo(() => buildWorkspaceGroups(snapshot, new Set(removingWorkspaceRoots)), [snapshot, removingWorkspaceRoots]);
  const workspace = workspaces.find((entry) => entry.project.id === snapshot?.project?.id);
  const nativeWorkspace = native.boot.workspaces.find((entry) => entry.id === workspace?.project.id);
  const mode = navigation.preferences.sidebarMode;
  const viewMode = previewView ?? resolveWorkspaceSidebarView(mode, navigation.route, workspace?.project.id ?? null);
  const { view: workspaceView, updateView: updateWorkspaceView } = useWorkspaceView(workspace?.project.id ?? "");
  const documentKind = workspaceView.documentKind;
  const obsidianDocuments = useObsidianDocuments(workspace?.project.id ?? "");
  const forgeOverview = workspace?.project.id === forgeItems.projectId ? forgeItems.overview : null;
  const forgeProvider = forgeOverview?.repo?.provider ?? null;
  const preferredShellId = resolvePreferredTerminalShellId(snapshot?.terminalShells ?? []);

  // Each mode searches different things, so switching modes starts a fresh search.
  useEffect(() => setQuery(""), [viewMode]);

  const chooseWorkspace = (projectId: string) => { navigation.closeTool(); setQuery(""); setError(null); actions.onFocusWorkspace(projectId); };
  const newThread = (group?: GroupRequest) => {
    setError(null); navigation.closeTool();
    void native.launch({ ...(workspace ? { projectId: workspace.project.id } : {}), ...(group ? { group } : {}) })
      .catch((cause: unknown) => setError(readIpcErrorMessage(cause, "Thread could not be opened.")));
  };
  const messageBot = (botId: string) => {
    setError(null); navigation.closeTool();
    navigation.setPreferences((current) => (current.sidebarMode === "bots" ? current : { ...current, sidebarMode: "bots" }));
    if (!nativeWorkspace) { setError("Open a workspace to message its bots."); return; }
    if (!native.store.openDirect(nativeWorkspace.id, botId)) setError(native.store.snapshot().error ?? "The chat could not be opened.");
  };
  /** Opens a Bots home page in the center, closing any open thread view. */
  const showBotsHome = (page: BotsHomePage) => { navigation.closeTool(); navigation.setPreferences((current) => ({ ...current, sidebarMode: "bots", botsHome: page })); showHome(); };
  const showAppsHome = () => { navigation.closeTool(); navigation.setPreferences((current) => ({ ...current, sidebarMode: "apps", activeAppId: null })); showHome(); };
  const launchNewTerminal = () => {
    if (!workspace) return;
    if (preferredShellId) {
      actions.onLaunchWorkspaceTerminal(workspace.project.id, createQuickTerminalPayload(preferredShellId, terminalQuickLaunchDefaults));
    } else {
      actions.onOpenCreateTerminal(createQuickTerminalDialogDefaults(preferredShellId, terminalQuickLaunchDefaults));
    }
  };

  const searchConfig = getSidebarSearchConfig(viewMode, documentKind, forgeProvider);
  const isThreadPrimary = viewMode === "threads" || viewMode === "inbox" || viewMode === "library" || viewMode === "mobile";
  const isRefreshPrimary = (viewMode === "issues" || viewMode === "merge-requests") && !forgeOverview?.repo;
  const primary = (() => {
    if (workspace) {
      switch (viewMode) {
        case "files":
          return { label: "New file", disabled: !workspaceFiles, run: () => setNewFileDialog(true) };
        case "documents":
          if (documentKind === "obsidian" && obsidianDocuments.enabled) {
            return {
              label: "New note",
              disabled: false,
              run: () => {
                navigation.openTool(workspace.project.id, "documents");
                void obsidianDocuments.createNote().then((createdPath) => {
                  if (createdPath) {
                    updateWorkspaceView({ documentKind: "obsidian", documentPath: createdPath });
                  }
                });
              }
            };
          }
          return documentKind === "specs"
            ? { label: "New spec", disabled: isCreatingSpec, run: () => { navigation.openTool(workspace.project.id, "documents"); actions.onCreateSpec(workspace.project.id); } }
            : { label: "New note", disabled: isCreatingNote, run: () => { navigation.openTool(workspace.project.id, "documents"); actions.onCreateNote(workspace.project.id); } };
        case "terminals":
          return { label: "New terminal", disabled: false, run: launchNewTerminal };
        case "browser":
          return { label: "New tab", disabled: false, run: () => { navigation.openTool(workspace.project.id, "browser"); actions.onOpenWorkspaceBrowser(workspace.project.id, "about:blank"); } };
        case "merge-requests":
          return forgeOverview?.repo
            ? { label: forgeProvider === "github" ? "New pull request" : "New merge request", disabled: false, run: () => { navigation.openTool(workspace.project.id, "merge-requests"); forgeItems.openCreatePullRequest(); } }
            : { label: "Refresh", disabled: forgeItems.loading, run: forgeItems.refresh };
        case "issues":
          return forgeOverview?.repo
            ? { label: "New issue", disabled: false, run: () => { navigation.openTool(workspace.project.id, "issues"); forgeItems.openCreateIssue(); } }
            : { label: "Refresh", disabled: forgeItems.loading, run: forgeItems.refresh };
        case "worktrees":
          return { label: "New worktree", disabled: removingWorkspaceRoots.includes(workspace.project.rootPath), run: () => setWorktreeDialog(true) };
        case "tasks":
          return { label: "New task", disabled: isCreatingTask, run: () => { navigation.openTool(workspace.project.id, "tasks"); actions.onCreateTask(workspace.project.id); } };
        case "workflows":
          return { label: "New workflow", disabled: false, run: () => openDesigner(workspace.project.id, null) };
        case "library":
          break;
      }
    }
    if (viewMode === "bots") return { label: "New bot", disabled: false, run: () => setBotEditor((current) => current + 1) };
    if (viewMode === "apps") return { label: "New app", disabled: false, run: showAppsHome };
    return { label: "New thread", disabled: !workspace, run: () => newThread() };
  })();

  const homeAction = (() => {
    if (viewMode === "bots") {
      return { label: "Bots home", ariaLabel: "Open Bots home", run: () => showBotsHome("bots") };
    }
    if (viewMode === "apps") {
      return { label: "Apps home", ariaLabel: "Open Apps home", run: showAppsHome };
    }
    if (viewMode === "tasks") {
      return { label: "Tasks home", ariaLabel: "Open Tasks home", run: () => { if (workspace) navigation.openTool(workspace.project.id, "tasks"); updateWorkspaceView({ taskPath: null }); } };
    }
    if (viewMode === "issues") {
      return { label: "Issues hub", ariaLabel: "Open Issues hub", run: () => { if (workspace) navigation.openTool(workspace.project.id, "issues"); forgeItems.showList(); } };
    }
    if (viewMode === "merge-requests") {
      const label = forgeProvider === "github" ? "Pull requests hub" : "Merge requests hub";
      return { label, ariaLabel: `Open ${label}`, run: () => { if (workspace) navigation.openTool(workspace.project.id, "merge-requests"); forgeItems.showList(); } };
    }
    return {
      label: "Workspace home",
      ariaLabel: "Open workspace home",
      run: () => {
        navigation.closeTool();
        showHome();
      }
    };
  })();

  return <aside aria-label="Workspace navigation" className={`workspace-shell-surface workspace-sidebar-panel relative z-[1] flex h-full min-h-0 flex-col overflow-hidden border-border/70 ${collapsed ? "items-center" : ""}`}>
    <div className={`flex w-full shrink-0 items-center ${collapsed ? "flex-col gap-1 px-1 py-3" : "gap-1 px-3 pt-3"}`}>
      <WorkspaceSwitcher workspaces={workspaces} activeId={snapshot?.project?.id ?? null} collapsed={collapsed} recentWorkspaces={recentWorkspaces}
        onSelect={chooseWorkspace} onOpenRecent={(rootPath, name) => { navigation.closeTool(); onOpenRecentWorkspace(rootPath, name); }} onAdd={actions.onChooseProject} />
      {workspace && viewMode !== "inbox" && <Button variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground" aria-label={homeAction.ariaLabel} tooltip={homeAction.label} onClick={homeAction.run}><Home className="size-4" aria-hidden="true" /></Button>}
      {!collapsed && workspace && <WorkspaceActions workspace={workspace} />}
      {!collapsed && workspace && <WorkspaceStatusIndicator workspace={workspace} />}
    </div>
    {workspace ? <>
      <div data-sidebar-preview-controls="" className={`w-full shrink-0 ${collapsed ? "flex flex-col items-center gap-1 pb-1" : "space-y-2 px-3 pb-3 pt-2"}`}>
        <Button variant="ghost" size={collapsed ? "icon" : "default"} className={collapsed ? "size-8" : "h-9 w-full justify-start px-2 text-sm font-normal"} disabled={primary.disabled} onClick={primary.run} aria-label={primary.label} tooltip={isThreadPrimary ? <KeybindingTooltip label={primary.label} commandId="open-create-agent" /> : collapsed ? primary.label : undefined}>
          {isRefreshPrimary
            ? <RefreshCcw className={`size-4 text-muted-foreground ${forgeItems.loading ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
            : <Plus className="size-4 text-muted-foreground" aria-hidden="true" />}
          {!collapsed && primary.label}
        </Button>
        {viewMode === "bots" && <Button variant="ghost" size={collapsed ? "icon" : "default"} className={collapsed ? "size-8" : "-mt-2 h-9 w-full justify-start px-2 text-sm font-normal"}
          onClick={() => showBotsHome("routines")} aria-label="Routines" tooltip={collapsed ? "Routines" : undefined}>
          <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />{!collapsed && "Routines"}</Button>}
        {!collapsed && searchConfig.visible && <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" aria-hidden="true" /><Input type="search" className="h-8 rounded-md border-transparent bg-transparent pl-8 text-xs shadow-none hover:bg-muted/40 focus-visible:border-border" placeholder={searchConfig.placeholder} aria-label={searchConfig.ariaLabel} value={query} onChange={(event) => setQuery(event.target.value)} /></div>}
      </div>
      {!collapsed && (error || navigation.preferenceError) && <p role="alert" className="px-4 pb-3 text-xs text-destructive">{error ?? navigation.preferenceError}</p>}
      <div data-sidebar-preview-body="" className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      {isWorkspaceToolView(viewMode) ? <WorkspaceToolSidebar tool={viewMode} workspace={workspace} query={query} collapsed={collapsed} />
      : viewMode === "inbox" ? <InboxSidebar collapsed={collapsed} />
      : viewMode === "apps" ? <AppsSidebar collapsed={collapsed} />
      : viewMode === "bots" ? <BotNavigation workspaceId={nativeWorkspace?.id ?? null} workspaceName={nativeWorkspace?.name ?? workspace.project.name} query={query} collapsed={collapsed}
        onStart={messageBot} onNavigate={() => { navigation.closeTool(); navigation.setPreferences((current) => (current.sidebarMode === "bots" ? current : { ...current, sidebarMode: "bots" })); }}
        onShowThreads={() => navigation.setPreferences((current) => ({ ...current, sidebarMode: "threads" }))}
        onNewGroup={nativeWorkspace ? () => setGroupDialog(true) : undefined} />
      : <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ThreadNavigation workspaceId={nativeWorkspace?.id ?? `unregistered:${workspace.project.id}`} query={query} unified collapsed={collapsed} onExpandSidebar={collapsed ? onToggleCollapsed : undefined} onNavigate={() => { navigation.closeTool(); if (previewView === "threads") navigation.setPreferences((current) => (current.sidebarMode === "threads" ? current : { ...current, sidebarMode: "threads" })); }}
            sort={navigation.preferences.threadSort} onSortChange={(threadSort) => navigation.setPreferences((current) => ({ ...current, threadSort }))}
            sourceFilter={navigation.preferences.threadSourceFilter} onSourceFilterChange={(threadSourceFilter) => navigation.setPreferences((current) => ({ ...current, threadSourceFilter }))}
            grouping={navigation.preferences.threadGrouping} onGroupingChange={(threadGrouping) => navigation.setPreferences((current) => ({ ...current, threadGrouping }))} />
          <SidebarSharedThreads collapsed={collapsed} />
        </div>}
      </div>
    </> : (
      <div data-sidebar-preview-body="" className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        {!collapsed && (
          <div className="flex flex-1 flex-col items-start justify-center gap-1.5 px-4 py-6 text-left">
            <p className="text-xs font-medium text-foreground">No workspace open</p>
            <p className="text-xs text-muted-foreground">Choose or add a workspace to start working.</p>
          </div>
        )}
      </div>
    )}
    <div className="w-full shrink-0"><WorkspaceUtilities collapsed={collapsed} /></div>
    {groupDialog && nativeWorkspace && <NewGroupDialog bots={effectiveBots(native.boot.personalization.bots, nativeWorkspace.id, native.boot.sharedBots)}
      workspaceName={nativeWorkspace.name} onClose={() => setGroupDialog(false)} onCreate={(group) => { setGroupDialog(false); newThread(group); }} />}
    {botEditor > 0 && <BotEditorDialog key={botEditor} target={null} workspace={nativeWorkspace ?? null}
      defaultScope={{ kind: "global" }}
      takenIds={knownBotIds(native.boot.personalization.bots, nativeWorkspace?.id ?? null, native.boot.sharedBots)} onClose={() => setBotEditor(0)} />}
    {worktreeDialog && workspace && <CreateWorktreeDialog project={workspace.project} onClose={() => setWorktreeDialog(false)} />}
    {newFileDialog && workspaceFiles && <NewFileDialog files={workspaceFiles.files} activePath={workspaceFiles.activePath} onClose={() => setNewFileDialog(false)} />}
  </aside>;
}
