import { useCallback } from "react";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { createQuickTerminalDialogDefaults, createQuickTerminalPayload } from "@/components/app/logic/terminalQuickLaunch";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";

/** Opens a terminal in a workspace with the user's quick-launch defaults, showing it in Terminals. */
export function useNewTerminal(): (projectId: string) => void {
  const terminalShells = useCanonicalAppSnapshot()?.terminalShells;
  const { terminalQuickLaunchDefaults } = useWorkspaceSidebarRuntime();
  const { onLaunchWorkspaceTerminal, onOpenCreateTerminal } = useWorkspaceSidebarActions();
  const { openTool } = useWorkspaceNavigation();
  return useCallback((projectId) => {
    const shellId = resolvePreferredTerminalShellId(terminalShells ?? []);
    openTool(projectId, "terminals");
    if (shellId) onLaunchWorkspaceTerminal(projectId, createQuickTerminalPayload(shellId, terminalQuickLaunchDefaults));
    else onOpenCreateTerminal(createQuickTerminalDialogDefaults(shellId, terminalQuickLaunchDefaults));
  }, [terminalShells, terminalQuickLaunchDefaults, onLaunchWorkspaceTerminal, onOpenCreateTerminal, openTool]);
}
