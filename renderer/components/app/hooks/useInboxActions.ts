import { useOpenRemoteThread } from "./useOpenRemoteThread";
import { useCallback, useMemo, useState } from "react";
import { inboxTarget } from "@shared/inbox/projection";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { useInbox } from "./useInbox";
import { useInboxOpen } from "./useInboxOpen";
import { useNativeRuntimePorts } from "./useNativeRuntimePorts";
import { useRemoteRuntimesStore } from "./useRemoteRuntimes";
import { remoteInboxActions } from "@/components/app/logic/remote-runtimes/inboxActions";
import type { InboxActions, InboxActionsFor } from "@/components/app/types/inbox.types";

/** What a user can do to an inbox item (open it, answer a waiting request, mark it), shared by the Inbox page and Work Home. `actionsFor` covers other computers. */
export function useInboxActions(): { actions: InboxActions; actionsFor: InboxActionsFor; execute: InboxActions["execute"]; actionError: string | null } {
  const { store } = useInbox();
  const { open } = useInboxOpen();
  const native = useNativeRuntimePorts();
  const remote = useRemoteRuntimesStore();
  const [actionError, setActionError] = useState<string | null>(null);
  const openRemoteThread = useOpenRemoteThread();
  const reporting = useCallback((run: InboxActions["execute"]): InboxActions["execute"] => async (command) => {
    setActionError(null);
    try { await run(command); }
    catch (cause) { setActionError(readIpcErrorMessage(cause, "The inbox could not be updated.")); throw cause; }
  }, []);
  const execute = useMemo(() => reporting(store.execute), [reporting, store]);
  const actions = useMemo<InboxActions>(() => ({
    open: (item) => open(inboxTarget(item)),
    async respond(item, response) {
      await native.store.client.execute({ kind: "respond", commandId: crypto.randomUUID(), conversationId: item.conversation.id, requestId: item.request.id, response });
    },
    execute
  }), [open, native.store.client, execute]);
  const actionsFor = useMemo<InboxActionsFor>(() => {
    const elsewhere = new Map<string, InboxActions>();
    return (runtimeId) => {
      if (runtimeId === null) return actions;
      const known = elsewhere.get(runtimeId);
      if (known) return known;
      const created = remoteInboxActions(remote, openRemoteThread, runtimeId, setActionError);
      const reported = { ...created, execute: reporting(created.execute) };
      elsewhere.set(runtimeId, reported);
      return reported;
    };
  }, [actions, remote, openRemoteThread, reporting]);
  return { actions, actionsFor, execute, actionError };
}
