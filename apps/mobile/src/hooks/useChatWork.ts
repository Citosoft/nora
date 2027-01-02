import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { ChatWork } from "@/types/conversationState.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import { workingThread } from "@/state/chatWork";
import { useConversation } from "./useConversation";
import { useConversationList } from "./useConversationList";

/** Follows the thread a bot is working in, only while its chat has a turn running. */
export function useChatWork({ session, snapshot }: ConnectedRuntime, chat: ConversationView): ChatWork {
  const active = chat.header.activeRuns.length > 0;
  const { state } = useConversationList(active ? session : null);
  const thread = active && state.status === "ready" ? workingThread(state.value, chat.header.conversation.id) : null;
  const work = useConversation(thread ? session : null, thread?.conversation.id ?? "", snapshot.liveUpdates).state;
  return { thread, view: work.status === "ready" && work.value.header.conversation.id === thread?.conversation.id ? work.value : null };
}
