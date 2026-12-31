import { useCallback } from "react";
import { FileText, TerminalSquare } from "lucide-react";
import { TitleBarAddButton } from "@/components/app/chrome/TitleBarAddButton";
import { TitleBarBackButton } from "@/components/app/chrome/TitleBarBackButton";
import { TitleBarTabStrip } from "@/components/app/chrome/TitleBarTabStrip";
import { useActiveTabStripCommands } from "@/components/app/hooks/useActiveTabStripCommands";
import { useRefreshWhileShown } from "@/components/app/hooks/useRefreshWhileShown";
import { settleFileText } from "@/components/app/logic/pendingFileDrafts";
import { draftKey, isEdited } from "@/components/app/logic/remote-workbench/documents";
import { remoteToolTabs } from "@/components/app/logic/remote-workbench/tabs";
import type { RemoteToolCenterProps } from "@/components/app/types/remoteWorkbench.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import { Button } from "@/components/ui/button";
import { RemoteDiffView } from "./RemoteDiffView";
import { RemoteFileView } from "./RemoteFileView";
import { RemoteTerminalView } from "./RemoteTerminalView";

/** Files or terminals of another computer's workspace, in place of its threads, with what is open as title bar tabs. */
export function RemoteToolCenter({ host, remote, tool }: RemoteToolCenterProps) {
  const { runtimeId, workspaceId, workbench, bench, online } = remote;
  const { tabs, activeId } = remoteToolTabs(bench, tool);
  const select = (tab: WorkspaceSessionTab): void => { if (tool === "terminals") workbench.selectTerminal(workspaceId, tab.id); else workbench.selectDocument(workspaceId, tab.id); };
  const closeTab = (tab: WorkspaceSessionTab): void => {
    if (tool === "terminals") { if (online) void workbench.closeTerminal(workspaceId, tab.id); return; }
    const document = bench.documents.find((entry) => entry.id === tab.id);
    if (!document) return;
    const edited = document.kind === "file" && isEdited({ ...document, draft: settleFileText(draftKey(runtimeId, workspaceId, document.id), document.draft) });
    if (!edited || window.confirm(`Close "${document.path}" without saving your edits?`)) workbench.closeDocument(workspaceId, document.id);
  };
  const showThreads = (): void => workbench.showTool(workspaceId, null);
  const newTerminal = (): void => { void workbench.openTerminal(workspaceId); };
  useActiveTabStripCommands({ active: true, tabs, activeTabId: activeId, onSelect: select, onClose: closeTab, navigateBack: showThreads, navigateForward: null });
  const refreshDocument = useCallback(() => { void workbench.refreshDocument(workspaceId); }, [workbench, workspaceId]);
  useRefreshWhileShown(online && tool === "files" ? refreshDocument : null);

  const terminal = bench.terminals.value?.find((entry) => entry.id === bench.activeTerminalId) ?? null;
  const document = bench.documents.find((entry) => entry.id === bench.activeDocumentId) ?? null;
  return <>
    <TitleBarBackButton navigateBack={showThreads} />
    <TitleBarTabStrip tabs={tabs} activeTabId={activeId} ariaLabel={`${tool === "terminals" ? "Terminals" : "Files"} on ${host.runtime.name}`} onSelect={select} onClose={closeTab}
      onCloseMany={(targets) => targets.forEach(closeTab)}
      addAction={tool === "terminals" && online ? <TitleBarAddButton aria-label="New terminal" tooltip="New terminal" onClick={newTerminal} /> : undefined} />
    {tool === "terminals"
      ? terminal ? <RemoteTerminalView key={terminal.id} runtimeId={runtimeId} terminal={terminal} online={online} />
        : <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <TerminalSquare className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{bench.terminals.error ?? `Run commands on ${host.runtime.name} from here. Terminals keep running when you close Nora.`}</p>
          <Button size="sm" disabled={!online} onClick={newTerminal}>New terminal</Button>
        </div>
      : document?.kind === "file" ? <RemoteFileView key={document.id} remote={remote} document={document} />
      : document ? <RemoteDiffView key={document.id} document={document} />
      : <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <FileText className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Choose a file from the sidebar to open it.</p>
      </div>}
  </>;
}
