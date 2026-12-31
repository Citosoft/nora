import { WorkspaceTitleBarTabs } from "@/components/app/chrome/WorkspaceTitleBarTabs";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { WorkspaceSessionPanelProvider } from "@/components/app/context/workspaceSessionPanelContext";
import { useThreadNavigationPorts } from "@/components/app/hooks/useThreadNavigationPorts";
import { useWorkspaceComputer } from "@/components/app/hooks/useWorkspaceComputer";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { NoteCenter as AppNoteCenter } from "@/components/app/notes/NoteCenter";
import { RemoteThreadCenter } from "@/components/app/panels/remote-runtimes/RemoteThreadCenter";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import { TaskPanel as AppTaskPanel } from "@/components/app/panels/TaskPanel";
import { WorkspaceSessionPanel as AppWorkspaceSessionPanel } from "@/components/app/panels/WorkspaceSessionPanel";
import { WorkspaceToolPanes } from "@/components/app/panels/workspace-tools/WorkspaceToolPanes";
import { ProjectSelectorScreen as AppProjectSelectorScreen } from "@/components/app/screens/ProjectSelectorScreen";
import { SpecCenter as AppSpecCenter } from "@/components/app/specs/SpecCenter";
import { TaskCenter as AppTaskCenter } from "@/components/app/tasks/TaskCenter";

export function AppMainCenterContent() {
  const { route, globalHomeOpen, preferences } = useWorkspaceNavigation();
  const { host } = useWorkspaceComputer();
  const hasActiveNativeThread = Boolean(useThreadNavigationPorts().state.layout.activeId);
  const {
    taskPanelProps,
    isTaskBoardOpen,
    isSpecBrowserOpen,
    isNoteBrowserOpen,
    shouldShowProjectSelectorScreen,
    workspaceSessionPanelProps
  } = useAppMainCenterContent();

  const showGlobalHome = globalHomeOpen || (shouldShowProjectSelectorScreen && !hasActiveNativeThread);
  const overlay = taskPanelProps ? <AppTaskPanel />
    : isTaskBoardOpen ? <AppTaskCenter />
    : isSpecBrowserOpen ? <AppSpecCenter />
    : isNoteBrowserOpen ? <AppNoteCenter />
    : showGlobalHome ? <AppProjectSelectorScreen /> : null;
  const obscured = !!overlay;
  const sessionPaneActive = !obscured && !route;
  return (
    <WorkspaceSessionPanelProvider value={workspaceSessionPanelProps}>
      <WorkspaceTitleBarTabs obscured={obscured} shouldShowProjectSelectorScreen={showGlobalHome} />
      <SessionTabStack className="h-full">
        {/* This computer's center stays mounted, so its terminals, pages and editors keep running while another is on screen. */}
        <SessionTabPane visible={!host}>
          <SessionTabStack className="h-full">
            <SessionTabPane visible={sessionPaneActive}>
              <AppWorkspaceSessionPanel />
            </SessionTabPane>
            {overlay && <SessionTabPane visible={!route} className="workspace-centers-content-surface bg-background">{overlay}</SessionTabPane>}
            <WorkspaceToolPanes />
          </SessionTabStack>
        </SessionTabPane>
        {host?.content && <SessionTabPane visible key={host.runtime.runtimeId}><RemoteThreadCenter host={host} content={host.content} mode={preferences.sidebarMode === "bots" ? "bots" : "threads"} /></SessionTabPane>}
      </SessionTabStack>
    </WorkspaceSessionPanelProvider>
  );
}
