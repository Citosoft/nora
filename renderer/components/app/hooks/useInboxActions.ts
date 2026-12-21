import { useCallback, useMemo, useState } from "react";
import { inboxTarget } from "@shared/inbox/projection";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { useInbox } from "./useInbox";
import { useInboxOpen } from "./useInboxOpen";
import { useNativeRuntimePorts } from "./useNativeRuntimePorts";
import type { InboxActions } from "@/components/app/types/inbox.types";

/** What a user can do to an inbox item (open it, answer a waiting request, mark it), shared by the Inbox page and Work Home. */
export function useInboxActions(): { actions: InboxActions; execute: InboxActions["execute"]; actionError: string | null } {
  const { store } = useInbox();
  const { open } = useInboxOpen();
  const native = useNativeRuntimePorts();
  const [actionError, setActionError] = useState<string | null>(null);
  const execute = useCallback(async (command: Parameters<InboxActions["execute"]>[0]) => {
    setActionError(null);
    try { await store.execute(command); }
    catch (cause) { setActionError(readIpcErrorMessage(cause, "The inbox could not be updated.")); throw cause; }
  }, [store]);
  const actions = useMemo<InboxActions>(() => ({
    open: (item) => open(inboxTarget(item)),
    async respond(item, response) {
      await native.store.client.execute({ kind: "respond", commandId: crypto.randomUUID(), conversationId: item.conversation.id, requestId: item.request.id, response });
    },
    execute
  }), [open, native.store.client, execute]);
  return { actions, execute, actionError };
}
