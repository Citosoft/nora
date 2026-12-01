import { GitBranch, MessageSquarePlus, TerminalSquare } from "lucide-react";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorktreePullRequests } from "@/components/app/hooks/useWorktreePullRequests";
import { filterBySearchText } from "@/components/app/logic/workspace-navigation/toolSidebars";
import {
  formatWorkspaceSidebarWorktreeLocationLabel,
  getWorkspaceSidebarPullRequestDotClass,
  sortWorkspaceSidebarWorktrees,
  workspaceSidebarHasPullRequestState
} from "@/components/app/logic/workspaceSidebarPresentation";
import type { WorkspaceToolSidebarBaseProps } from "@/components/app/types/toolSidebars.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Worktrees mode in the main sidebar: checkout list with quick terminal and thread launch actions. */
export function WorktreesSidebar({ workspace, query, collapsed }: WorkspaceToolSidebarBaseProps) {
  const projectId = workspace.project.id;
  const snapshot = useCanonicalAppSnapshot();
  const actions = useWorkspaceSidebarActions();
  const { removingWorkspaceRoots } = useWorkspaceSidebarRuntime();
  const { openTool } = useWorkspaceNavigation();
  const statuses = useWorktreePullRequests(workspace);

  if (collapsed) return <div className="min-h-0 flex-1" />;

  const removing = removingWorkspaceRoots.includes(workspace.project.rootPath);
  const sorted = sortWorkspaceSidebarWorktrees(workspace.worktrees, workspace.project.rootPath);
  const worktrees = filterBySearchText(
    sorted,
    query,
    (entry) => `${entry.branch} ${formatWorkspaceSidebarWorktreeLocationLabel(entry, workspace.project.rootPath)}`
  );
  const focusedId = snapshot?.sessions.find((session) => session.id === snapshot.currentSessionId)?.focusedWorktreeId;

  return (
    <nav aria-label="Workspace worktrees" className="min-h-0 w-full flex-1 overflow-y-auto px-3 pb-2">
      {worktrees.length > 0 ? (
        <ul className="space-y-0.5">
          {worktrees.map((worktree) => {
            const focused = focusedId === worktree.id;
            const location = formatWorkspaceSidebarWorktreeLocationLabel(worktree, workspace.project.rootPath);
            const pullRequestStatus = statuses[`${projectId}:${worktree.branch.trim()}`] ?? null;
            return (
              <li
                key={worktree.id}
                className={`group flex items-center rounded-md ${focused ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
              >
                <button
                  type="button"
                  disabled={removing}
                  aria-current={focused ? "page" : undefined}
                  onClick={() => void actions.onFocusWorkspaceWorktree(projectId, worktree.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <GitBranch className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-foreground">{worktree.branch}</span>
                      {workspaceSidebarHasPullRequestState(pullRequestStatus?.state) && pullRequestStatus && (
                        <span
                          className={cn("size-2 shrink-0 rounded-full", getWorkspaceSidebarPullRequestDotClass(pullRequestStatus.state))}
                          role="img"
                          aria-label={`Pull request status: ${pullRequestStatus.label}`}
                        />
                      )}
                    </span>
                    <span className="block truncate text-[11px] opacity-70">{location}</span>
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={removing}
                  className="size-6 shrink-0 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                  aria-label={`New thread on ${worktree.branch}`}
                  tooltip="New thread"
                  onClick={() => actions.onOpenCreateAgentOnWorktree(projectId, worktree.id)}
                >
                  <MessageSquarePlus className="size-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={removing}
                  className="mr-1 size-6 shrink-0 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                  aria-label={`Open terminal on ${worktree.branch}`}
                  tooltip="Open terminal"
                  onClick={() => {
                    actions.onLaunchQuickTerminalOnWorktree(projectId, worktree.id);
                    openTool(projectId, "terminals");
                  }}
                >
                  <TerminalSquare className="size-3.5" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-2 py-3 text-xs text-muted-foreground">
          {query.trim() ? "No matching worktrees." : "No worktrees detected yet."}
        </p>
      )}
    </nav>
  );
}
