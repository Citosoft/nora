import { useMemo } from "react";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import { chatRequestFilter } from "@/components/app/logic/chatWorkThreads";
import { useNativeConversationPorts } from "./useNativeConversationPorts";
import { useTranscriptFollow } from "./useTranscriptFollow";
import { useWaitingRequests } from "./useWaitingRequests";

/** Requests arrive through the inbox independently of messages, including successive questions in a single turn. */
export function useChatTranscript(view: ConversationView | null, chatId: string | null, threadId?: string | null) {
  const { workThreads } = useNativeConversationPorts();
  const include = useMemo(() => chatRequestFilter(workThreads, chatId, threadId), [workThreads, chatId, threadId]);
  const requests = useWaitingRequests(include);
  const latestRequest = requests.toasts.at(-1)?.request.id;
  const items = view?.items;
  const activity = useMemo(() => ({ items, latestRequest }), [items, latestRequest]);
  return { transcript: useTranscriptFollow(activity), requests };
}
