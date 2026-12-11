import { TerminalSquare } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { noraTerminalClient } from "@/components/app/clients/noraTerminalClient";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useRecentlyActiveIds } from "@/components/app/hooks/useRecentlyActiveIds";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { MAX_MOUNTED_TERMINAL_PANES } from "@/components/app/constants/mountedTerminalPanes";
import { releaseDetachedTerminalSession } from "@/components/app/logic/terminalSessionRegistry";
import { isRunnableTerminalPreset } from "@/components/app/logic/terminalPresets";
import { createQuickTerminalPayload } from "@/components/app/logic/terminalQuickLaunch";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";
import {
  closeTerminalPane,
  containsTerminalPane,
  createTerminalLeaf,
  pruneTerminalSplitTree,
  splitTerminalPane
} from "@/components/app/logic/terminalSplitTree";
import { ManualTerminal } from "@/components/app/panels/ManualTerminal";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import type { TerminalPaneNode, TerminalSplitDirection } from "@/components/app/types/terminalSplitTree.types";
import type { WorkspaceToolProps } from "@/components/app/types/workspaceNavigation.types";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { TerminalSession } from "@shared/appTypes";
import { TerminalLaunchMenuItems } from "./TerminalLaunchMenuItems";

export function WorkspaceTerminalsTool({ workspace }: WorkspaceToolProps) {
  const projectId = workspace.project.id;
  const { view, updateView } = useWorkspaceView(projectId);
  const knownIds = useRef(new Set(workspace.terminals.map((terminal) => terminal.id)));
  const selected = workspace.terminals.find((terminal) => terminal.id === view.terminalId) ?? workspace.terminals.at(-1);
  const retainedTerminalIds = useRecentlyActiveIds(selected?.id ?? null, MAX_MOUNTED_TERMINAL_PANES);
  const releasedTerminalKey = workspace.terminals.filter((terminal) => !retainedTerminalIds.has(terminal.id)).map((terminal) => terminal.id).join("\n");
  // Tabs nobody has used lately give back their xterm; showing one again replays its output from the main process.
  useEffect(() => {
    if (releasedTerminalKey) releasedTerminalKey.split("\n").forEach(releaseDetachedTerminalSession);
  }, [releasedTerminalKey]);
  const snapshot = useCanonicalAppSnapshot();
  const actions = useWorkspaceSidebarActions();
  const { terminalPresets, terminalQuickLaunchDefaults } = useWorkspaceSidebarRuntime();
  const [splitTrees, setSplitTrees] = useState<TerminalPaneNode[]>([]);
  const splitCounterRef = useRef(0);

  const terminalsById = useMemo(
    () => new Map<string, TerminalSession>(workspace.terminals.map((terminal) => [terminal.id, terminal])),
    [workspace.terminals]
  );

  useEffect(() => {
    const liveIds = new Set(workspace.terminals.map((terminal) => terminal.id));
    setSplitTrees((current) => {
      if (!current.length) return current;
      const next = current
        .map((tree) => pruneTerminalSplitTree(tree, liveIds))
        .filter((tree): tree is TerminalPaneNode => tree !== null && tree.kind === "split");
      return next.length === current.length && next.every((tree, index) => tree === current[index]) ? current : next;
    });
  }, [workspace.terminals]);

  useEffect(() => {
    const added = workspace.terminals.filter((terminal) => !knownIds.current.has(terminal.id));
    knownIds.current = new Set(workspace.terminals.map((terminal) => terminal.id));
    const next = added.at(-1) ?? selected;
    if (next && next.id !== view.terminalId) updateView({ terminalId: next.id });
  }, [workspace.terminals, selected?.id, view.terminalId, updateView]);

  const handleSplitTerminal = useCallback(async (targetTerminalId: string, direction: TerminalSplitDirection): Promise<void> => {
    const existingIds = new Set(workspace.terminals.map((terminal) => terminal.id));
    const preferredShellId = resolvePreferredTerminalShellId(snapshot?.terminalShells ?? []);
    const nextState = await noraTerminalClient.createTerminal(
      createQuickTerminalPayload(preferredShellId, terminalQuickLaunchDefaults)
    );
    const created = nextState.terminals.find((terminal) => !existingIds.has(terminal.id))
      ?? nextState.terminals.at(-1);
    if (!created || created.id === targetTerminalId) return;
    splitCounterRef.current += 1;
    const splitId = `split-${splitCounterRef.current}`;
    setSplitTrees((current) => {
      const existingIndex = current.findIndex((tree) => containsTerminalPane(tree, targetTerminalId));
      if (existingIndex >= 0) {
        return current.map((tree, index) =>
          index === existingIndex ? splitTerminalPane(tree, targetTerminalId, created.id, direction, splitId) : tree
        );
      }
      return [...current, splitTerminalPane(createTerminalLeaf(targetTerminalId), targetTerminalId, created.id, direction, splitId)];
    });
    updateView({ terminalId: created.id });
  }, [snapshot?.terminalShells, terminalQuickLaunchDefaults, updateView, workspace.terminals]);

  const handleCloseSplitPane = useCallback((terminalId: string): void => {
    setSplitTrees((current) =>
      current
        .map((tree) => (containsTerminalPane(tree, terminalId) ? closeTerminalPane(tree, terminalId) : tree))
        .filter((tree): tree is TerminalPaneNode => tree !== null && tree.kind === "split")
    );
    void noraTerminalClient.destroyTerminal(terminalId);
  }, []);

  const activeSplitTree = useMemo(
    () => (selected ? splitTrees.find((tree) => containsTerminalPane(tree, selected.id)) ?? null : null),
    [selected, splitTrees]
  );

  const renderSplitNode = (node: TerminalPaneNode): React.ReactNode => {
    if (node.kind === "leaf") {
      const terminal = terminalsById.get(node.terminalId);
      if (!terminal) return null;
      return (
        <div key={terminal.id} className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ManualTerminal
            terminal={terminal}
            isActivePane={selected?.id === terminal.id}
            onFocusPane={() => {
              if (view.terminalId !== terminal.id) updateView({ terminalId: terminal.id });
            }}
            onSplit={(direction) => { void handleSplitTerminal(terminal.id, direction); }}
            onClosePane={() => handleCloseSplitPane(terminal.id)}
          />
        </div>
      );
    }
    return (
      <div
        key={node.id}
        className={cn(
          "flex min-h-0 min-w-0 flex-1 gap-px bg-border/70",
          node.direction === "horizontal" ? "flex-row" : "flex-col"
        )}
      >
        {renderSplitNode(node.first)}
        {renderSplitNode(node.second)}
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {activeSplitTree ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{renderSplitNode(activeSplitTree)}</div>
      ) : (
        <SessionTabStack>
          {workspace.terminals.map((terminal) => (
            <SessionTabPane key={terminal.id} visible={selected?.id === terminal.id} retained={retainedTerminalIds.has(terminal.id)} deferMount>
              <ManualTerminal
                terminal={terminal}
                onSplit={(direction) => { void handleSplitTerminal(terminal.id, direction); }}
              />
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
      )}
    </div>
  );
}
