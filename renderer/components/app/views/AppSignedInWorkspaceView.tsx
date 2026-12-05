import { ChangesPanelSection } from "@/components/app/panels/ChangesPanelSection";
import { WorkspaceSessionLoadingOverlay } from "@/components/app/chrome/WorkspaceSessionLoadingOverlay";
import { AppMainCenterContentProvider } from "@/components/app/context/appMainCenterContentContext";
import { useAppSignedInWorkspaceView } from "@/components/app/context/appSignedInWorkspaceViewContext";
import { LocalTerminalDockProvider } from "@/components/app/context/localTerminalDockContext";
import { WorkspaceFilesProvider } from "@/components/app/context/workspaceFilesContext";
import { WorkspaceRuntimeProvider } from "@/components/app/context/workspaceRuntimeContext";
import { WorkspaceSidebarProvider } from "@/components/app/context/workspaceSidebarContext";
import { LocalTerminalDock as AppLocalTerminalDock } from "@/components/app/panels/LocalTerminalDock";
import { RunningProjectFloatingToolbar } from "@/components/app/panels/RunningProjectFloatingToolbar";
import { useTitleBarLayout } from "@/components/app/hooks/useTitleBarLayout";
import { WorkspaceSidebar as AppWorkspaceSidebar } from "@/components/app/sidebar/WorkspaceSidebar";
import { SidebarModeStrip } from "@/components/app/sidebar/SidebarModeStrip";
import { AppMainCenterContent } from "@/components/app/views/AppMainCenterContent";
import { MobileRemoteOverlay } from "@/components/app/panels/mobile-remote/MobileRemoteOverlay";
import { SIDEBAR_SLIDE_DURATION_MS } from "@/components/app/constants/uiLayout";
import { useSettledCollapse } from "@/components/app/hooks/useSettledCollapse";
import { useMemo } from "react";

export function AppSignedInWorkspaceView() {
  const {
    workspaceRuntimeValue,
    gridTemplateColumns,
    areSidebarsSwapped,
    workspaceSidebarContextValue,
    isWorkspaceSidebarCollapsed,
    workspaceSidebarWidth,
    onStartWorkspaceSidebarResize,
    appMainCenterContentValue,
    localTerminalDockProps,
    workspaceSessionLoadingOverlayProps,
    hasActiveWorkspace,
    changesPanelSectionProps,
    isChangesSidebarCollapsed,
    changesSidebarWidth,
    onStartChangesSidebarResize
  } = useAppSignedInWorkspaceView();
  const titleBarLayout = useTitleBarLayout();
  // Sidebars keep their expanded content (at full width, clipped by the shrinking track) until the slide finishes.
  const isWorkspaceSidebarSettledCollapsed = useSettledCollapse(isWorkspaceSidebarCollapsed, SIDEBAR_SLIDE_DURATION_MS);
  const isChangesSidebarSettledCollapsed = useSettledCollapse(isChangesSidebarCollapsed, SIDEBAR_SLIDE_DURATION_MS);
  const sidebarValue = useMemo(
    () => workspaceSidebarContextValue.collapsed === isWorkspaceSidebarSettledCollapsed
      ? workspaceSidebarContextValue
      : { ...workspaceSidebarContextValue, collapsed: isWorkspaceSidebarSettledCollapsed },
    [isWorkspaceSidebarSettledCollapsed, workspaceSidebarContextValue]
  );

  const workspaceSidebarCell = (
    <div className={`flex min-h-0 min-w-0 overflow-hidden ${areSidebarsSwapped ? "flex-row-reverse" : ""}`} style={{ gridColumn: areSidebarsSwapped ? 3 : 1, gridRow: 1 }}>
      <SidebarModeStrip edge={areSidebarsSwapped ? "right" : "left"} />
      <div className="workspace-sidebar-frame relative min-h-0 min-w-0 flex-1" data-chrome-edge={areSidebarsSwapped ? "right" : "left"}
        style={isWorkspaceSidebarSettledCollapsed ? undefined : { minWidth: workspaceSidebarWidth }}>
      <AppWorkspaceSidebar />
      {!isWorkspaceSidebarCollapsed ? (
        <div
          role="separator"
          aria-label="Resize projects sidebar"
          aria-orientation="vertical"
          className={[
            "absolute inset-y-0 z-20 w-1.5 cursor-col-resize bg-transparent transition hover:bg-border/60",
            areSidebarsSwapped ? "left-0" : "right-0"
          ].join(" ")}
          onPointerDown={onStartWorkspaceSidebarResize}
        />
      ) : null}
      </div>
    </div>
  );

  // Stays mounted while collapsed (zero-width, invisible) so panel drafts like the commit message survive toggling.
  const changesSidebarCell = hasActiveWorkspace ? (
    <div className={isChangesSidebarSettledCollapsed ? "invisible min-h-0 overflow-hidden" : `relative flex min-h-0 min-w-0 flex-col overflow-hidden ${areSidebarsSwapped ? "items-start" : "items-end"}`} style={{ gridColumn: areSidebarsSwapped ? 1 : 3, gridRow: 1 }}>
      {/* Fixed width, anchored to the outer edge, so the panel slides rather than reflowing as the track animates. */}
      <div className="flex min-h-0 flex-1 flex-col" style={{ width: changesSidebarWidth }}>
        <ChangesPanelSection {...changesPanelSectionProps} />
      </div>
      {!isChangesSidebarCollapsed && <div role="separator" aria-label="Resize changes sidebar" aria-orientation="vertical"
        className={`absolute inset-y-0 z-20 w-1.5 cursor-col-resize bg-transparent transition hover:bg-border/60 ${areSidebarsSwapped ? "right-0" : "left-0"}`} onPointerDown={onStartChangesSidebarResize} />}
    </div>
  ) : (
    <div className="min-h-0" style={{ gridColumn: areSidebarsSwapped ? 1 : 3, gridRow: 1 }} aria-hidden />
  );

  const centerColumnCell = (
    <div ref={titleBarLayout?.setContentColumn} data-changes-sidebar-open={hasActiveWorkspace && !isChangesSidebarCollapsed} style={{ gridColumn: 2, gridRow: 1 }} className="center-column-host relative flex min-h-0 min-w-0 flex-col overflow-hidden border-x border-t border-border/70 bg-background">
      <div className="min-h-0 flex-1 overflow-hidden">
        <AppMainCenterContent />
      </div>
      {hasActiveWorkspace ? <RunningProjectFloatingToolbar /> : null}
      <WorkspaceSessionLoadingOverlay {...workspaceSessionLoadingOverlayProps} />
    </div>
  );

  return (
    <WorkspaceSidebarProvider value={sidebarValue}>
    <WorkspaceRuntimeProvider value={workspaceRuntimeValue}>
    <AppMainCenterContentProvider value={appMainCenterContentValue}>
    <WorkspaceFilesProvider fileHandlers={changesPanelSectionProps.fileHandlers} activePath={changesPanelSectionProps.chrome.activeFilePath}>
      <div
        className="workbench-grid relative grid h-full min-h-0 grid-rows-[minmax(0,1fr)] overflow-hidden"
        style={{
          gridTemplateColumns,
          transitionDuration: `${SIDEBAR_SLIDE_DURATION_MS}ms`
        }}
      >
        {workspaceSidebarCell}
        {centerColumnCell}
        {changesSidebarCell}
        <MobileRemoteOverlay edge={areSidebarsSwapped ? "right" : "left"} />
        <LocalTerminalDockProvider value={localTerminalDockProps}>
          <AppLocalTerminalDock />
        </LocalTerminalDockProvider>
      </div>
    </WorkspaceFilesProvider>
    </AppMainCenterContentProvider>
    </WorkspaceRuntimeProvider>
    </WorkspaceSidebarProvider>
  );
}
