import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { NoraThreadOperations, NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import { ownsWorker } from "./workerOwnership";
import { listedThreads, threadTranscript } from "./threadViews";

const HISTORY_PAGE = 200;

/** Bots can revisit their own threads and workers they started; Nora sees every thread on its host. */
function visibleTo(conversation: Conversation, { conversation: current, audience }: NoraToolContext, owner: Conversation | null): boolean {
  if (conversation.workspace.environmentId !== current.workspace.environmentId) return false;
  return audience === "nora" || (!!current.bot && (conversation.bot?.botId === current.bot.botId || ownsWorker(conversation, current, owner)));
}

export function createThreadOperations(options: NoraToolOperationOptions): NoraThreadOperations {
  const visible = (conversation: Conversation, context: NoraToolContext): boolean =>
    visibleTo(conversation, context, conversation.parentId ? options.host.header(conversation.parentId)?.conversation ?? null : null);
  return {
    list(query, context) {
      const current = context.conversation;
      return listedThreads(options.host.summaries().filter(({ conversation }) => visible(conversation, context)
        && (query.allWorkspaces || conversation.workspace.projectId === current.workspace.projectId)), options.boot().workspaces, query, current.id);
    },
    read(conversationId, limit, context) {
      const header = options.host.header(conversationId);
      if (!header || !visible(header.conversation, context)) throw new Error(`No thread with id "${conversationId}". Call list_threads for the ids.`);
      const page = options.host.conversationHistory({ conversationId, scope: "timeline", limit: HISTORY_PAGE });
      return threadTranscript(header.conversation.title, page, limit);
    }
  };
}
