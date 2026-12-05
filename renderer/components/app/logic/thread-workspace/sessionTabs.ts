import { effectiveBots } from "@shared/bots/catalog";
import { chatParticipants } from "@/components/app/logic/chatParticipants";
import { isBotChatDocument } from "@/components/app/logic/directChats";
import { threadDocumentTitle } from "@/components/app/logic/thread-workspace/changes";
import type { ThreadDocument, ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";

/** Open thread documents as primary workspace tabs; bot chats carry their participants and threads carry their provider or bot identity. */
export function buildThreadSessionTabs(state: ThreadWorkspaceSnapshot, documents: readonly ThreadDocument[], workspaceId: string | null): WorkspaceSessionTab[] {
  if (!documents.length) return [];
  const bots = effectiveBots(state.boot.personalization.bots, workspaceId, state.boot.sharedBots);
  const providerLabels = new Map(state.boot.providers.map((provider) => [provider.kind, provider.label]));
  return documents.map((document) => {
    const conversationId = document.target.kind === "thread" ? document.target.conversationId : null;
    const conversation = state.summaries.find((entry) => entry.conversation.id === conversationId)?.conversation ?? null;
    const isBotChat = isBotChatDocument(state, document);
    const provider = isBotChat ? null : (conversation?.provider ?? state.runtime[document.id]?.readyBinding ?? document.provider ?? null);
    return {
      kind: "thread",
      id: document.id,
      name: threadDocumentTitle(document, state.summaries),
      status: state.runtime[document.id]?.error ? "error" : "idle",
      participants: chatParticipants(conversation, document, bots),
      isBotChat,
      bot: conversation?.bot ? { botId: conversation.bot.botId, name: conversation.bot.name, avatar: conversation.bot.avatar } : null,
      providerKind: provider?.kind ?? null,
      providerLabel: provider ? providerLabels.get(provider.kind) : undefined,
      providerConnection: provider?.connection ?? "unknown"
    };
  });
}
