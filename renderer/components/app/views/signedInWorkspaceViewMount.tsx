import { COLLAPSED_SIDEBAR_WIDTH, SIDEBAR_MODE_STRIP_WIDTH } from "@/components/app/constants/uiLayout";
import { useAppShellLayoutSlice } from "@/components/app/context/appShellBuildContexts";
import { AppSignedInWorkspaceViewProvider } from "@/components/app/context/appSignedInWorkspaceViewContext";
import { useAppCenterContentValue } from "@/components/app/hooks/useAppCenterContentValue";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useChangesPanelSectionValue } from "@/components/app/hooks/useChangesPanelSectionValue";
import { useWorkspaceSidebarValue } from "@/components/app/hooks/useWorkspaceSidebarValue";
import { useWorkspaceComputer } from "@/components/app/hooks/useWorkspaceComputer";
import { AppSignedInWorkspaceView } from "@/components/app/views/AppSignedInWorkspaceView";
import { useMemo, type PointerEvent, type ReactElement } from "react";

/**
 * Builds the signed-in workspace provider subtree from existing shell contexts and
 * center/sidebar/changes derived values — keeps that wiring out of the chrome tree.
 */
export function useSignedInWorkspaceViewMount(): ReactElement | null {
  const layout = useAppShellLayoutSlice();
  const { features } = useWorkspaceComputer();
  const sessionCenter = useSessionCenterPorts();
  const workspaceSidebarContextValue = useWorkspaceSidebarValue();
  const changesPanelSectionProps = useChangesPanelSectionValue();
  const appMainCenterContentValue = useAppCenterContentValue();

  return useMemo(() => {
    if (!layout.workspaceRuntimeValue) {
      return null;
    }

    const workspaceTrack = `${SIDEBAR_MODE_STRIP_WIDTH + (layout.isWorkspaceSidebarCollapsed ? COLLAPSED_SIDEBAR_WIDTH : layout.workspaceSidebarWidth)}px`;
    // Collapsed for a computer whose changes cannot be shown, without touching the saved choice for this one.
    const isChangesSidebarCollapsed = layout.isChangesSidebarCollapsed || !features.changes;
    // A collapsed changes sidebar is fully hidden; the title bar toggle reopens it.
    const changesTrack =
      layout.hasActiveWorkspace && !isChangesSidebarCollapsed ? `${layout.changesSidebarWidth}px` : "0px";
    const gridTemplateColumns = layout.sidebarsSwapped
      ? `${changesTrack} minmax(0, 1fr) ${workspaceTrack}`
      : `${workspaceTrack} minmax(0, 1fr) ${changesTrack}`;

    const value = {
      workspaceRuntimeValue: layout.workspaceRuntimeValue,
      gridTemplateColumns,
      areSidebarsSwapped: layout.sidebarsSwapped,
      workspaceSidebarContextValue,
      isWorkspaceSidebarCollapsed: layout.isWorkspaceSidebarCollapsed,
      workspaceSidebarWidth: layout.workspaceSidebarWidth,
      onStartWorkspaceSidebarResize: (event: PointerEvent<HTMLDivElement>) =>
        layout.startSidebarResize("left", event),
      appMainCenterContentValue,
      localTerminalDockProps: {
        terminal: layout.localTerminalState,
        resolvedTheme: sessionCenter.resolvedTheme,
        terminalThemeId: sessionCenter.terminalThemeId,
        terminalFontId: sessionCenter.terminalFontId,
        width: layout.localTerminalDockWidth,
        isCollapsed: layout.isLocalTerminalDockCollapsed,
        isCreating: layout.isCreatingLocalTerminal,
        focusVersion: layout.localTerminalDockFocusVersion,
        onEnsureOpen: () => {
          void layout.ensureLocalTerminalOpen();
        },
        onWidthChange: layout.setLocalTerminalDockWidth,
        onToggleCollapsed: () => layout.setIsLocalTerminalDockCollapsed((current) => !current)
      },
      workspaceSessionLoadingOverlayProps: {
        workspaceLoading: layout.workspaceLoading,
        isAddingWorkspace: layout.isAddingWorkspace,
        appClosingState: layout.appClosingState,
        onDismissWorkspaceLoading: layout.dismissWorkspaceLoading
      },
      hasActiveWorkspace: layout.hasActiveWorkspace,
      changesPanelSectionProps,
      isChangesSidebarCollapsed,
      changesSidebarWidth: layout.changesSidebarWidth,
      onStartChangesSidebarResize: (event: PointerEvent<HTMLDivElement>) =>
        layout.startSidebarResize("right", event)
    };

    return (
      <AppSignedInWorkspaceViewProvider value={value}>
        <AppSignedInWorkspaceView />
      </AppSignedInWorkspaceViewProvider>
    );
  }, [
    features,
    appMainCenterContentValue,
    sessionCenter.resolvedTheme,
    sessionCenter.terminalFontId,
    sessionCenter.terminalThemeId,
    changesPanelSectionProps,
    layout.appClosingState,
    layout.changesSidebarWidth,
    layout.dismissWorkspaceLoading,
    layout.hasActiveWorkspace,
    layout.isChangesSidebarCollapsed,
    layout.isCreatingLocalTerminal,
    layout.isLocalTerminalDockCollapsed,
    layout.isWorkspaceSidebarCollapsed,
    layout.sidebarsSwapped,
    layout.localTerminalDockFocusVersion,
    layout.ensureLocalTerminalOpen,
    layout.localTerminalDockWidth,
    layout.localTerminalState,
    layout.setIsLocalTerminalDockCollapsed,
    layout.setLocalTerminalDockWidth,
    layout.startSidebarResize,
    layout.workspaceLoading,
    layout.workspaceRuntimeValue,
    layout.workspaceSidebarWidth,
    workspaceSidebarContextValue
  ]);
}
