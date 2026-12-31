import { Play } from "lucide-react";
import { useOptionalChromeShellPorts } from "@/components/app/context/chromeShellPortsContext";
import { useWorkspaceSidebarActions } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { resolveThreadRunTarget } from "@/components/app/logic/thread-workspace/runTarget";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";
import { createScriptTerminalPayload } from "@/components/app/logic/workspaceScripts";
import type { ThreadRunSectionProps } from "@/components/app/types/threadInsights.types";
import { Button } from "@/components/ui/button";

/** The shell-only run control is skipped where the panel renders without the signed-in shell (the standalone simulator). */
export function ThreadRunSection({ workspace }: ThreadRunSectionProps) {
  return useOptionalChromeShellPorts() ? <ThreadRunControl workspace={workspace} /> : null;
}

/** Starts the checkout's dev server in a terminal rooted in the folder this thread works in. */
function ThreadRunControl({ workspace }: ThreadRunSectionProps) {
  const snapshot = useCanonicalAppSnapshot();
  const { onLaunchWorkspaceTerminal } = useWorkspaceSidebarActions();
  const { openTool } = useWorkspaceNavigation();
  const run = snapshot ? resolveThreadRunTarget(snapshot, workspace) : null;
  const shellId = snapshot ? resolvePreferredTerminalShellId(snapshot.terminalShells) : null;
  if (!run || workspace.environmentId !== "local") return null;
  return <div className="space-y-1.5 border-t border-border/50 pt-3">
    <p className="font-medium">Run</p>
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground" title={`${run.script.command} (in ${workspace.branch || workspace.path})`}>{run.script.command}</span>
      <Button size="sm" variant="outline" className="h-7 shrink-0 gap-1.5 px-2 text-[10px]" disabled={!shellId} aria-label={`Run ${run.script.command} in this thread's checkout`}
        onClick={() => {
          if (!shellId) return;
          onLaunchWorkspaceTerminal(run.projectId, createScriptTerminalPayload(run.script, shellId, run.target));
          openTool(run.projectId, "terminals");
        }}><Play className="size-3" aria-hidden="true" />Run</Button>
    </div>
    {!shellId && <p role="status" className="text-[10px] text-muted-foreground">No terminal shell is available.</p>}
  </div>;
}
