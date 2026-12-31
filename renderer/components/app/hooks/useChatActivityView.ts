import { useCallback, useMemo } from "react";
import { threadPreferences } from "@shared/personalization/threads";
import { withoutClearedActivity } from "@/components/app/logic/chatActivityVisibility";
import type { ChatActivityEvent, ChatActivityView } from "@/components/app/types/chatActivity.types";
import { useRemoteHost } from "./useRemoteHost";
import { useNativeRuntimePorts } from "./useNativeRuntimePorts";

/** Applies the user's activity preferences and earlier clears to a chat's activity. */
export function useChatActivityView(chatId: string | null, events: readonly ChatActivityEvent[]): ChatActivityView {
  const remoteHost = useRemoteHost();
  const { boot, request } = useNativeRuntimePorts();
  const clearedThrough = chatId ? boot.personalization.chatActivityClears?.[chatId] : undefined;
  const kept = useMemo(() => withoutClearedActivity(events, clearedThrough), [events, clearedThrough]);
  const onClear = useCallback(async (through: string): Promise<void> => {
    if (chatId) await request({ kind: "clear-chat-activity", conversationId: chatId, through });
  }, [chatId, request]);
  return { events: kept, hideAfterDays: threadPreferences(boot.personalization).hideActivityAfterDays, onClear: remoteHost ? null : onClear };
}
