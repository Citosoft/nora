import { useEffect, useRef } from "react";
import { useInbox } from "@/components/app/hooks/useInbox";
import { useInboxOpen } from "@/components/app/hooks/useInboxOpen";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import {
  buildBotDirectMessageToast,
  selectNewDirectMessageOutcomes,
  unreadDirectMessageOutcomeIds
} from "@/components/app/logic/botDirectMessageToasts";
import type { UseBotDirectMessageToastsArgs } from "@/components/app/types/botDirectMessageToasts.types";

/**
 * Announces newly arrived unread bot direct messages with an in-app toast when that DM is not currently on screen,
 * and clears a conversation's toast as soon as the user opens it.
 */
export function useBotDirectMessageToasts({
  settingsOpen,
  closeSettingsPage,
  showToast,
  dismissToast
}: UseBotDirectMessageToastsArgs): void {
  const { state: inboxState } = useInbox();
  const { store, boot } = useNativeRuntimePorts();
  const threadState = useThreadWorkspaceSnapshot(store);
  const { route } = useWorkspaceNavigation();
  const { open } = useInboxOpen();

  const activeDocument = threadState.layout.documents.find((entry) => entry.id === threadState.layout.activeId);
  const viewedConversationId = !settingsOpen && !route && activeDocument?.target.kind === "thread"
    ? activeDocument.target.conversationId
    : null;

  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const toastByConversationRef = useRef<Map<string, number>>(new Map());

  // Read latest navigation/settings callbacks via refs so toast actions never hold stale closures.
  const latestRef = useRef({ boot, settingsOpen, closeSettingsPage, open, viewedConversationId });
  latestRef.current = { boot, settingsOpen, closeSettingsPage, open, viewedConversationId };

  useEffect(() => {
    if (!viewedConversationId) return;
    const existingToastId = toastByConversationRef.current.get(viewedConversationId);
    if (existingToastId !== undefined) {
      toastByConversationRef.current.delete(viewedConversationId);
      dismissToast(existingToastId);
    }
  }, [dismissToast, viewedConversationId]);

  useEffect(() => {
    if (inboxState.loading) return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      seenIdsRef.current = unreadDirectMessageOutcomeIds(inboxState.snapshot.items);
      return;
    }

    const { arrived, nextSeen } = selectNewDirectMessageOutcomes(
      inboxState.snapshot.items,
      seenIdsRef.current,
      latestRef.current.viewedConversationId
    );
    seenIdsRef.current = nextSeen;

    for (const item of arrived) {
      const conversationId = item.conversation.id;
      const previousToastId = toastByConversationRef.current.get(conversationId);
      if (previousToastId !== undefined) {
        toastByConversationRef.current.delete(conversationId);
        dismissToast(previousToastId);
      }

      const toastId = showToast({
        ...buildBotDirectMessageToast(item, latestRef.current.boot, () => {
          toastByConversationRef.current.delete(conversationId);
          dismissToast(toastId);
          if (latestRef.current.settingsOpen) {
            latestRef.current.closeSettingsPage();
          }
          latestRef.current.open({ kind: "thread", conversationId });
        }),
        onDismissed: (dismissedId) => {
          if (toastByConversationRef.current.get(conversationId) === dismissedId) {
            toastByConversationRef.current.delete(conversationId);
          }
        }
      });
      toastByConversationRef.current.set(conversationId, toastId);
    }
  }, [dismissToast, inboxState.loading, inboxState.snapshot.items, showToast]);
}
