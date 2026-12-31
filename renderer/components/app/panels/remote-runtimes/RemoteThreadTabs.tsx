import { useMemo } from "react";
import { TitleBarAddButton } from "@/components/app/chrome/TitleBarAddButton";
import { TitleBarBackButton } from "@/components/app/chrome/TitleBarBackButton";
import { TitleBarTabStrip } from "@/components/app/chrome/TitleBarTabStrip";
import { useActiveTabStripCommands } from "@/components/app/hooks/useActiveTabStripCommands";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { useThreadTabsPorts } from "@/components/app/hooks/useThreadTabsPorts";
import { openRemoteDraft } from "@/components/app/logic/remote-runtimes/hosts";
import { buildThreadSessionTabs } from "@/components/app/logic/thread-workspace/sessionTabs";
import { filterSessionTabsForMode } from "@/components/app/logic/titleBarTabStrip";
import type { RemoteThreadTabsProps } from "@/components/app/types/remoteRuntimes.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";

/** Another computer's open threads in the title bar, in place of this computer's tabs; Back returns to this computer. */
export function RemoteThreadTabs({ host, mode }: RemoteThreadTabsProps) {
  const { close } = useRemoteRuntimesStore();
  const { state, store } = useThreadCenterPorts();
  const { documents, activeId } = useThreadTabsPorts();
  const workspaceId = state.layout.focusedWorkspaceId;
  const tabs = useMemo(() => filterSessionTabsForMode(buildThreadSessionTabs(state, documents, workspaceId), mode), [state, documents, workspaceId, mode]);
  const select = (tab: WorkspaceSessionTab): void => store.focusDocument(tab.id);
  const closeTab = (tab: WorkspaceSessionTab): void => store.closeDocument(tab.id);
  useActiveTabStripCommands({ active: true, tabs, activeTabId: activeId, onSelect: select, onClose: closeTab, navigateBack: close, navigateForward: null });
  return <>
    <TitleBarBackButton navigateBack={close} />
    <TitleBarTabStrip tabs={tabs} activeTabId={activeId} ariaLabel={`${mode === "bots" ? "Bot chats" : "Threads"} on ${host.runtime.name}`} onSelect={select} onClose={closeTab}
      onCloseMany={(targets) => targets.forEach(closeTab)}
      addAction={workspaceId && mode === "threads" ? <TitleBarAddButton aria-label="New thread" tooltip="New thread" onClick={() => openRemoteDraft(store)} /> : undefined} />
  </>;
}
