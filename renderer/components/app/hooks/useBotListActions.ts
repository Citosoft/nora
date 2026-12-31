import { useMemo, useRef, useState } from "react";
import { THIS_COMPUTER_ID } from "@/components/app/logic/bot-list/view";
import { startingWorkspaceId } from "@/components/app/logic/remote-runtimes/ownWorkspaces";
import type { BotListActions, BotListDialog, BotListDialogRequest } from "@/components/app/types/botList.types";
import type { RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import type { ThreadWorkspaceStore } from "@/components/app/types/thread-workspace/state.types";
import { useNativeRuntimePorts } from "./useNativeRuntimePorts";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "./useRemoteRuntimes";
import { useWorkspaceNavigation } from "./useWorkspaceNavigation";

/** Runs the Bots sidebar's actions on whichever computer has the bot, bringing it on screen when something there opens. */
export function useBotListActions(workspaceId: string | null) {
  const { store: ownThreads } = useNativeRuntimePorts();
  const { hosts } = useRemoteRuntimes();
  const remotes = useRemoteRuntimesStore();
  const { closeTool, setPreferences } = useWorkspaceNavigation();
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<BotListDialog | null>(null);
  const opened = useRef(0);
  const hostOf = (computerId: string): RemoteHost | null => hosts.find(({ runtime }) => runtime.runtimeId === computerId) ?? null;
  const threadsOf = (computerId: string): ThreadWorkspaceStore | null => computerId === THIS_COMPUTER_ID ? ownThreads : hostOf(computerId)?.content?.threads ?? null;
  /** The workspace new things on a computer go in. */
  const workspaceOn = (computerId: string): string | null => {
    if (computerId === THIS_COMPUTER_ID) return workspaceId;
    const there = threadsOf(computerId)?.snapshot();
    return there ? startingWorkspaceId(there.boot.workspaces, there.layout.focusedWorkspaceId) : null;
  };
  const enter = (computerId: string, targetId: string | null, mode: "bots" | "threads" = "bots"): void => {
    setError(null);
    if (computerId === THIS_COMPUTER_ID) { remotes.close(); closeTool(); }
    else if (targetId) { hostOf(computerId)?.content?.workbench.showTool(targetId, null); remotes.open(computerId, targetId); }
    setPreferences((current) => current.sidebarMode === mode ? current : { ...current, sidebarMode: mode });
  };
  const openDialog = (request: BotListDialogRequest): void => setDialog({ ...request, key: ++opened.current });
  const actions: BotListActions = {
    message({ computer, item, workspaceId: targetId }) {
      const threads = threadsOf(computer.id);
      if (!threads || !targetId) { setError(computer.id === THIS_COMPUTER_ID ? "Open a workspace to message its bots." : `${computer.name} has no workspace to open this chat in.`); return; }
      enter(computer.id, targetId);
      if (!threads.openDirect(targetId, item.id)) setError(threads.snapshot().error ?? "The chat could not be opened.");
    },
    openRow(computer, row) {
      const threads = threadsOf(computer.id);
      if (!threads) return;
      enter(computer.id, row.workspaceId);
      if (row.target.kind === "draft") threads.focusDocument(row.target.documentId); else threads.openThread(row.target.conversationId);
    },
    togglePin(computer, row) { if (row.target.kind === "thread") threadsOf(computer.id)?.togglePin(row.target.conversationId); },
    setSettled(computer, row, settled) {
      const threads = threadsOf(computer.id);
      // A refused settle (work still running) leaves the row as it was; refreshing shows the true state.
      if (threads && row.target.kind === "thread") void threads.setSettled({ kind: "thread", conversationId: row.target.conversationId }, settled).catch(() => threads.refresh());
    },
    async rename(computer, row, title) { if (row.target.kind === "thread") await threadsOf(computer.id)?.renameThread(row.target.conversationId, title); },
    discardDraft(computer, row) { if (row.target.kind === "draft") threadsOf(computer.id)?.discardDraft(row.target.documentId); },
    showThreads: ({ computer, workspaceId: targetId }) => enter(computer.id, targetId, "threads"),
    showInfo: ({ computer, item, workspaceId: targetId }) => openDialog({ kind: "show", computerId: computer.id, workspaceId: targetId, botId: item.id }),
    edit: ({ computer, item, workspaceId: targetId }) => openDialog({ kind: "edit", computerId: computer.id, workspaceId: targetId, botId: item.id }),
    remove: ({ computer, item, workspaceId: targetId }) => openDialog({ kind: "remove", computerId: computer.id, workspaceId: targetId, botId: item.id }),
    newBot: (computer) => openDialog({ kind: "new-bot", computerId: computer.id, workspaceId: workspaceOn(computer.id), template: null, moved: null })
  };
  return {
    actions, error, dialog, openDialog, workspaceOn, enter,
    dialogHost: useMemo(() => dialog && hosts.find(({ runtime }) => runtime.runtimeId === dialog.computerId) || null, [dialog, hosts]),
    closeDialog: () => setDialog(null),
    threadsOf
  };
}
