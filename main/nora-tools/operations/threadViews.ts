import type { ConversationHistoryPage, ConversationSummary } from "@shared/types/conversation/queries.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { NoraThreadInfo, NoraThreadMessage, NoraThreadQuery, NoraThreadTranscript } from "@main/types/nora-tools/noraTools.types";

const MESSAGE_MAX_CHARS = 6000;

function threadStatus({ conversation, latestRun, pendingRequestCount, queuedCount }: ConversationSummary): string {
  if (conversation.archivedAt) return "settled";
  if (pendingRequestCount) return latestRun?.state === "awaiting-approval" ? "needs approval" : "needs input";
  if (conversation.queuePaused && queuedCount) return "queue paused";
  return latestRun ? latestRun.state.replace("-", " ") : "ready";
}

/** Threads as the tools list them, newest first. The caller has already left out those it may not show. */
export function listedThreads(summaries: readonly ConversationSummary[], workspaces: readonly NativeWorkspace[], query: Pick<NoraThreadQuery, "includeSettled" | "limit">,
  currentId: string | null): NoraThreadInfo[] {
  const names = new Map(workspaces.map((entry) => [entry.id, entry.name]));
  return summaries.filter(({ conversation }) => query.includeSettled || !conversation.archivedAt)
    .sort((a, b) => b.conversation.updatedAt.localeCompare(a.conversation.updatedAt))
    .slice(0, query.limit)
    .map((summary) => ({ id: summary.conversation.id, title: summary.conversation.title,
      workspace: names.get(summary.conversation.workspace.projectId) ?? summary.conversation.workspace.path,
      bot: summary.conversation.bot?.name ?? null, status: threadStatus(summary), updatedAt: summary.conversation.updatedAt,
      current: summary.conversation.id === currentId }));
}

export function threadTranscript(title: string, page: ConversationHistoryPage, limit: number): NoraThreadTranscript {
  if (page.scope !== "timeline") throw new Error("This thread's history could not be read.");
  const messages = page.items.flatMap((item): NoraThreadMessage[] => item.kind === "message" && item.complete && item.text.trim()
    ? [{ role: item.role, createdAt: item.createdAt,
      text: item.text.length > MESSAGE_MAX_CHARS ? `${item.text.slice(0, MESSAGE_MAX_CHARS)}\n[…message shortened]` : item.text }] : []);
  return { title, messages: messages.slice(-limit), truncated: messages.length > limit || page.nextBefore !== null };
}
