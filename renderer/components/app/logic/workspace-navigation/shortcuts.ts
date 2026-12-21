import type { Experience } from "@shared/types/personalization/roles.types";
import { availableWorkspaceTools } from "@/components/app/logic/workspace-navigation/tools";
import { NAVIGATION_KEYBINDING_COMMAND_IDS } from "@shared/keybindings/commandIds";
import type { NavigationKeybindingCommandId } from "@shared/types/keybindings/keybindings.types";
import type { NavigationShortcutTarget, NavigationShortcutTargets } from "@/components/app/types/workspaceNavigation.types";

export const NAVIGATION_SHORTCUT_TARGETS: NavigationShortcutTargets = {
  "show-inbox": { kind: "sidebar-mode", mode: "inbox" },
  "show-threads": { kind: "sidebar-mode", mode: "threads" },
  "show-bots": { kind: "sidebar-mode", mode: "bots" },
  "show-apps": { kind: "sidebar-mode", mode: "apps" },
  "open-workspace-tasks": { kind: "workspace-tool", tool: "tasks" },
  "open-workspace-workflows": { kind: "workspace-tool", tool: "workflows" },
  "open-workspace-worktrees": { kind: "workspace-tool", tool: "worktrees" },
  "open-workspace-merge-requests": { kind: "workspace-tool", tool: "merge-requests" },
  "open-workspace-issues": { kind: "workspace-tool", tool: "issues" },
  "open-workspace-documents": { kind: "workspace-tool", tool: "documents" },
  "open-workspace-library": { kind: "workspace-tool", tool: "library" }
};

/** Resolve hints from the same targets that dispatch navigation shortcuts. */
export function navigationShortcutCommand(target: NavigationShortcutTarget): NavigationKeybindingCommandId | undefined {
  return NAVIGATION_KEYBINDING_COMMAND_IDS.find((id) => {
    const candidate = NAVIGATION_SHORTCUT_TARGETS[id];
    return candidate.kind === "sidebar-mode"
      ? target.kind === "sidebar-mode" && candidate.mode === target.mode
      : target.kind === "workspace-tool" && candidate.tool === target.tool;
  });
}

/** Whether a shortcut can act now: all work sections and tools require an active workspace (git tools also need Git). */
export function canRunNavigationShortcut(target: NavigationShortcutTarget, workspace: { git: boolean; experience?: Experience } | null): boolean {
  if (workspace === null) return false;
  if (target.kind === "sidebar-mode") return true;
  return availableWorkspaceTools(workspace.git, workspace.experience).includes(target.tool);
}
