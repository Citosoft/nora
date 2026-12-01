import { TerminalSquare } from "lucide-react";
import { useEffect, useRef } from "react";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { isRunnableTerminalPreset } from "@/components/app/logic/terminalPresets";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";
import { ManualTerminal } from "@/components/app/panels/ManualTerminal";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import type { WorkspaceToolProps } from "@/components/app/types/workspaceNavigation.types";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { TerminalLaunchMenuItems } from "./TerminalLaunchMenuItems";

export function WorkspaceTerminalsTool({ workspace }: WorkspaceToolProps) {
  const projectId = workspace.project.id;
  const { view, updateView } = useWorkspaceView(projectId);
  const knownIds = useRef(new Set(workspace.terminals.map((terminal) => terminal.id)));
  const selected = workspace.terminals.find((terminal) => terminal.id === view.terminalId) ?? workspace.terminals.at(-1);
  const snapshot = useCanonicalAppSnapshot();
  const actions = useWorkspaceSidebarActions();
  const { terminalPresets, terminalQuickLaunchDefaults } = useWorkspaceSidebarRuntime();

  useEffect(() => {
    const added = workspace.terminals.filter((terminal) => !knownIds.current.has(terminal.id));
    knownIds.current = new Set(workspace.terminals.map((terminal) => terminal.id));
    const next = added.at(-1) ?? selected;
    if (next && next.id !== view.terminalId) updateView({ terminalId: next.id });
  }, [workspace.terminals, selected?.id, view.terminalId, updateView]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SessionTabStack>
        {workspace.terminals.map((terminal) => (
          <SessionTabPane key={terminal.id} visible={selected?.id === terminal.id}>
            <ManualTerminal terminal={terminal} />
          </SessionTabPane>
        ))}
        {!selected && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <TerminalSquare className="size-8 text-muted-foreground" aria-hidden="true" />
            <h3 className="text-sm font-medium">Terminal for {workspace.project.name}</h3>
            <p className="max-w-sm text-xs text-muted-foreground">
              Open a shell in this workspace, or run a script. Sessions keep running while you work elsewhere.
            </p>
            <DropdownMenu trigger={<Button variant="outline" size="sm" className="h-8 text-xs">New terminal</Button>}>
              <TerminalLaunchMenuItems
                workspace={workspace}
                focusedProjectId={snapshot?.project?.id ?? null}
                terminalShells={snapshot?.terminalShells ?? []}
                preferredShellId={resolvePreferredTerminalShellId(snapshot?.terminalShells ?? [])}
                terminalQuickLaunchDefaults={terminalQuickLaunchDefaults}
                runnableGlobalTerminalPresets={terminalPresets.filter(isRunnableTerminalPreset)}
                onFocusWorkspace={actions.onFocusWorkspace}
                onLaunchWorkspaceTerminal={actions.onLaunchWorkspaceTerminal}
                onOpenCreateTerminal={actions.onOpenCreateTerminal}
                onOpenWorkspaceTerminalPresets={actions.onOpenWorkspaceTerminalPresets}
              />
            </DropdownMenu>
          </div>
        )}
      </SessionTabStack>
    </div>
  );
}
