import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import { getActiveTabStripCommands } from "@/components/app/logic/activeTabStripCommands";
import { appSidebarUndoStack } from "@/components/app/logic/sidebarUndoStack";
import { createQuickTerminalPayload } from "@/components/app/logic/terminalQuickLaunch";
import type { KeyboardShortcutActionsBuildDeps } from "@/components/app/types/keyboardShortcutActionsBuild.types";
import type { ShortcutActionMap } from "@/components/app/types/workflow.types";

export const buildKeyboardShortcutActions = (d: KeyboardShortcutActionsBuildDeps): ShortcutActionMap => {
  const openRecentWorkspaceByIndex = (index: number): void => {
    const rootPath = d.snapshot?.recentProjects[index]?.rootPath;
    if (!rootPath) {
      return;
    }

    void d.safely(() => noraWorkspaceClient.selectProject(rootPath));
  };

  const jumpToTab = (index: number): void => {
    getActiveTabStripCommands()?.focusByIndex(index);
  };

  return {
    "open-workspace-quick-search": () => {
      if (!d.snapshot?.project) {
        return;
      }

      d.setActiveView("main");
      d.setWorkspaceQuickSearchRequestId((current) => current + 1);
    },
    "open-workspace-switcher": () => {
      d.uiCommands.openWorkspaceSwitcherDialog();
    },
    "toggle-workspace-sidebar": () => {
      d.setIsWorkspaceSidebarCollapsed((current) => !current);
    },
    "toggle-changes-sidebar": () => {
      d.setIsChangesSidebarCollapsed((current) => !current);
    },
    "open-settings": () => {
      d.openSettingsPage();
    },
    "open-startup-dependencies": () => {
      d.openStartupDependenciesDialog();
    },
    "open-create-terminal": () => {
      if (!d.snapshot?.project) {
        return;
      }

      d.setActiveView("main");
      void d.createTerminalWithStatus(
        createQuickTerminalPayload(d.defaultTerminalShellId, d.appSettingsTerminalQuickLaunchDefaults)
      );
    },
    "open-add-workspace": () => {
      d.uiCommands.openAddWorkspaceDialog();
    },
    "open-recent-workspace-1": () => {
      openRecentWorkspaceByIndex(0);
    },
    "open-recent-workspace-2": () => {
      openRecentWorkspaceByIndex(1);
    },
    "open-recent-workspace-3": () => {
      openRecentWorkspaceByIndex(2);
    },
    "open-recent-workspace-4": () => {
      openRecentWorkspaceByIndex(3);
    },
    "open-recent-workspace-5": () => {
      openRecentWorkspaceByIndex(4);
    },
    "open-workspace-browser": () => {
      if (!d.snapshot?.project) {
        return;
      }

      d.handleOpenWorkspaceBrowser(d.snapshot.project.id);
    },
    "toggle-local-terminal-dock": () => {
      d.setIsLocalTerminalDockCollapsed((current) => !current);
    },
    "focus-local-terminal-dock": () => {
      void d.focusLocalTerminalDock();
    },
    "open-create-agent": () => {
      if (!d.snapshot?.project) {
        return;
      }

      d.setActiveView("main");
      d.uiCommands.openNewThread();
    },
    "focus-previous-session-tab": () => {
      getActiveTabStripCommands()?.focusAdjacent(-1);
    },
    "focus-next-session-tab": () => {
      getActiveTabStripCommands()?.focusAdjacent(1);
    },
    "close-active-session-tab": () => {
      getActiveTabStripCommands()?.closeActive();
    },
    "navigate-back": () => {
      getActiveTabStripCommands()?.navigateBack();
    },
    "navigate-forward": () => {
      getActiveTabStripCommands()?.navigateForward();
    },
    "reopen-closed-tab": () => {
      getActiveTabStripCommands()?.reopenClosed();
    },
    "undo-sidebar-action": () => {
      void appSidebarUndoStack.undoLatest().catch(() => {});
    },
    "jump-to-thread-1": () => jumpToTab(0),
    "jump-to-thread-2": () => jumpToTab(1),
    "jump-to-thread-3": () => jumpToTab(2),
    "jump-to-thread-4": () => jumpToTab(3),
    "jump-to-thread-5": () => jumpToTab(4),
    "jump-to-thread-6": () => jumpToTab(5),
    "jump-to-thread-7": () => jumpToTab(6),
    "jump-to-thread-8": () => jumpToTab(7),
    "jump-to-thread-9": () => jumpToTab(8),
    "open-keyboard-shortcuts": () => {
      d.uiCommands.openKeyboardShortcutsDialog();
    }
  };
};
