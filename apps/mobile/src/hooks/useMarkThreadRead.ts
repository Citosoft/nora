import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { subscribeToForeground } from "@/platform/foregroundSignals";
import { finishedRunId } from "@/state/chatState";
import { isForeground } from "@/platform/isForeground";

/** Marks a chat's finished work as read on the computer while the chat is on screen, so its unread dot goes everywhere. */
export function useMarkThreadRead(session: RuntimeSession | null, enabled: boolean, view: ConversationView | null): void {
  const conversationId = view?.header.conversation.id ?? null;
  const finished = view ? finishedRunId(view) : null;
  useFocusEffect(useCallback(() => {
    if (!session || !enabled || !conversationId || !finished) return undefined;
    const mark = (): void => {
      if (!isForeground()) return;
      // Only a dot depends on this, and opening the chat again tries again.
      session.client.updateInbox({ kind: "mark-thread-read", conversationId }).catch(() => undefined);
    };
    mark();
    return subscribeToForeground(mark);
  }, [session, enabled, conversationId, finished]));
}
