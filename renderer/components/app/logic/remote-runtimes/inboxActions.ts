import { inboxTarget } from "@shared/inbox/projection";
import type { InboxActions, InboxStore } from "@/components/app/types/inbox.types";
import type { RemoteHost, RemoteRuntimesStore } from "@/components/app/types/remoteRuntimes.types";

/** Longest a sent answer keeps its row busy while the item leaves the other computer's inbox. */
const ANSWERED_WAIT_MS = 3_000;

function untilGone(inbox: InboxStore, itemId: string): Promise<void> {
  const present = (): boolean => inbox.state().snapshot.items.some((item) => item.id === itemId);
  return new Promise((resolve) => {
    if (!present()) { resolve(); return; }
    const finish = (): void => { stop(); clearTimeout(timer); resolve(); };
    const stop = inbox.subscribe(() => { if (!present()) finish(); });
    const timer = setTimeout(finish, ANSWERED_WAIT_MS);
  });
}

/** The inbox actions for items on another computer. Every one is carried out there. */
export function remoteInboxActions(store: RemoteRuntimesStore, openThread: RemoteRuntimesStore["openThread"], runtimeId: string, onError: (message: string) => void): InboxActions {
  const host = (): RemoteHost => {
    const found = store.snapshot().hosts.find((entry) => entry.runtime.runtimeId === runtimeId);
    if (!found) throw new Error("This computer is no longer on your account.");
    return found;
  };
  return {
    open(item) {
      const target = inboxTarget(item);
      if (target.kind !== "thread") return;
      void openThread(runtimeId, target.conversationId).then((opened) => {
        if (!opened) onError(`This thread on ${host().runtime.name} could not be opened. Try again once it has loaded.`);
      }).catch(() => onError("This thread could not be opened."));
    },
    async respond(item, response) {
      const { inbox, content, runtime } = host();
      if (!content) throw new Error(`${runtime.name} is still loading. Try again in a moment.`);
      await content.threads.client.execute({ kind: "respond", commandId: crypto.randomUUID(), conversationId: item.conversation.id, requestId: item.request.id, response });
      await untilGone(inbox, item.id);
    },
    execute: (command) => host().inbox.execute(command)
  };
}
