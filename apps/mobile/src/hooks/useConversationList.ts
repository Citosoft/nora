import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { affectsSummaries } from "@/state/eventRelevance";
import { useSessionResource } from "./useSessionResource";

/** Conversations on one computer, newest activity first: the open ones, or the archived ones. */
export function useConversationList(session: RuntimeSession | null, archived = false) {
  return useSessionResource<ConversationSummary[]>(session, async (client) => {
    const summaries = await client.conversations({ settled: archived });
    return [...summaries].sort((left, right) => Date.parse(right.conversation.updatedAt) - Date.parse(left.conversation.updatedAt));
  }, { key: archived ? "archived" : "open", isAffectedBy: affectsSummaries });
}
